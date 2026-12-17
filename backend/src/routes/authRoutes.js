const express = require('express');
const router = express.Router();
const passport = require('../config/passport');
const { generateToken } = require('../utils/tokens');
const sessions = require('../utils/sessions');
const { exportUserData } = require('../services/dataExport');
const { passwordError, clampLimit } = require('../utils/validate');
const bcrypt = require('bcrypt');
const pool = require('../config/db');
const { register, login, getMe } = require('../controllers/authController');
const { requireAuth, SUSPENDED_MESSAGE } = require('../middleware/authMiddleware');
const limits = require('../middleware/rateLimits');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// ── Cover/audio URL resolution — shared with playlistController.js, see
// utils/trackUrls.js for the fuzzy-filesystem-match + upload-branching logic. ──
const { getCoverUrl, getAudioUrl, buildTrackUrls } = require('../utils/trackUrls');
const geo = require('../services/geo');
const { isAllowed, safeFilename, verifyUploads, deleteUploadedFile, FORM_LIMITS } = require('../utils/uploads');
const { checkStorage, requireArtist } = require('../utils/storage');
const { assertNameAvailable, effectiveName, sendNameError, verifiedAccountForArtist, NameError } = require('../services/artistIdentity');
const { assertUsernameAvailable } = require('../services/usernames');
const { cleanLine, cleanParagraph, LIMITS } = require('../utils/cleanText');

// ── Ensure uploads directory exists ──
const uploadDir = path.join(__dirname, '../../assets/uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// ── Multer config ──
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  // Extension comes from the checked type, never the user's filename
  filename: (req, file, cb) => cb(null, safeFilename('avatar', file.mimetype)),
});

const upload = multer({
  storage,
  limits: { ...FORM_LIMITS, files: 1, fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    isAllowed(file.mimetype, 'image') ? cb(null, true) : cb(new Error('Invalid file type'));
  },
});

// Upload profile picture
router.post('/upload-avatar', requireAuth, limits.uploads, checkStorage, upload.single('avatar'), verifyUploads, async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const avatarUrl = `http://localhost:5000/uploads/${req.file.filename}`;
    // Swap in the new picture and get the old one back in the same statement,
    // then remove the old file so replaced avatars don't pile up on disk.
    const result = await pool.query(
      `UPDATE users u SET profile_picture = $1
       FROM (SELECT profile_picture FROM users WHERE id = $2) prev
       WHERE u.id = $2
       RETURNING prev.profile_picture AS previous`,
      [avatarUrl, req.user.id]
    );
    const previous = result.rows[0]?.previous;
    if (previous && previous !== avatarUrl) deleteUploadedFile(previous);
    res.json({ avatarUrl });
  } catch (err) {
    console.error('Avatar upload error:', err);
    res.status(500).json({ error: 'Upload failed' });
  }
});

// ── Multer config for musician track uploads — audio required, cover optional.
// Separate from the avatar `upload` instance above since it needs two named fields
// and a much larger size limit for audio files. ──
const trackStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const prefix = file.fieldname === 'audio' ? 'track-audio' : 'track-cover';
    cb(null, safeFilename(prefix, file.mimetype));
  },
});

const trackUpload = multer({
  storage: trackStorage,
  limits: { ...FORM_LIMITS, files: 2, fileSize: 25 * 1024 * 1024 }, // 25MB max — comfortably covers a full track at high bitrate
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'audio') {
      isAllowed(file.mimetype, 'audio') ? cb(null, true) : cb(new Error('Invalid audio file type'));
    } else if (file.fieldname === 'cover') {
      isAllowed(file.mimetype, 'image') ? cb(null, true) : cb(new Error('Invalid cover image type'));
    } else {
      cb(new Error('Unexpected field'));
    }
  },
});

// Musician track upload — only accounts with is_artist=true can publish tracks.
// Inserted straight into seed_tracks so uploads flow through every existing
// search/discovery/playback path exactly like Andrew's imported catalog, just
// flagged is_user_upload so URL resolution skips the fuzzy filesystem match
// (see getCoverUrl/getAudioUrl above) in favor of these tracks' own stored URLs.
router.post(
  '/tracks/upload',
  requireAuth,
  limits.uploads,
  requireArtist,    // before the file arrives, not after (SR-16)
  checkStorage,
  trackUpload.fields([{ name: 'audio', maxCount: 1 }, { name: 'cover', maxCount: 1 }]),
  verifyUploads,
  async (req, res) => {
    try {
      const artistCheck = await pool.query(
        `SELECT is_artist, display_name, username, location, genre, subgenre, mood, sound_description,
                location_lat, location_lng, location_country, location_region
         FROM users WHERE id = $1`,
        [req.user.id]
      );
      const account = artistCheck.rows[0];
      if (!account?.is_artist) {
        return res.status(403).json({ error: 'Only artist accounts can upload tracks.' });
      }

      const audioFile = req.files?.audio?.[0];
      if (!audioFile) return res.status(400).json({ error: 'An audio file is required.' });

      const title = cleanLine(req.body.title, LIMITS.trackTitle);
      const album = cleanLine(req.body.album, LIMITS.album) || null;
      if (!title) return res.status(400).json({ error: 'Title is required.' });
      // The uploader confirms they hold the rights, every time, and the moment is
      // kept with the track (Terms section 3; scripts/copyright.js). The files
      // already received are removed by verifyUploads when this refuses.
      if (req.body.rights_confirmed !== 'true') {
        return res.status(400).json({ error: 'Please confirm you have the rights to upload this track.', code: 'RIGHTS_NOT_CONFIRMED' });
      }

      const artistName = account.display_name || account.username;
      const uploadedAudioUrl = `http://localhost:5000/uploads/${audioFile.filename}`;
      const coverFile = req.files?.cover?.[0];
      const uploadedCoverUrl = coverFile ? `http://localhost:5000/uploads/${coverFile.filename}` : null;

      // ── Genre/subgenre/mood/tag5/location all come from the musician's own
      // profile (captured once during onboarding) rather than being re-asked per
      // upload — every track this musician publishes gets the same tags, matching
      // the enriched_db.csv vocabulary just like Andrew's imported catalog rows,
      // and feeding the personalized radio station / Hot in Here matching. ──
      // ── Re-uploading a title this musician already has overwrites that row
      // (ON CONFLICT below), so note its current files to remove afterwards. ──
      const previousFiles = await pool.query(
        `SELECT uploaded_audio_url, uploaded_cover_url FROM seed_tracks
         WHERE title = $1 AND artist = $2 AND uploader_user_id = $3 AND is_user_upload = TRUE`,
        [title.trim(), artistName, req.user.id]
      );

      const result = await pool.query(
        `INSERT INTO seed_tracks
           (title, artist, album, genre, subgenre, mood, tag5, location,
            uploader_user_id, is_user_upload, uploaded_audio_url, uploaded_cover_url,
            location_lat, location_lng, location_country, location_region, rights_confirmed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, $10, $11, $12, $13, $14, $15, NOW())
         ON CONFLICT (title, artist) DO UPDATE SET
           rights_confirmed_at = NOW(),
           album = EXCLUDED.album,
           genre = EXCLUDED.genre,
           subgenre = EXCLUDED.subgenre,
           mood = EXCLUDED.mood,
           tag5 = EXCLUDED.tag5,
           location = EXCLUDED.location,
           location_lat = EXCLUDED.location_lat,
           location_lng = EXCLUDED.location_lng,
           location_country = EXCLUDED.location_country,
           location_region = EXCLUDED.location_region,
           uploaded_audio_url = EXCLUDED.uploaded_audio_url,
           uploaded_cover_url = EXCLUDED.uploaded_cover_url
         -- Only overwrite a track this same musician uploaded earlier. Without
         -- this, anyone whose display name matched an existing artist could
         -- replace that artist's audio by uploading a song with the same title.
         WHERE seed_tracks.uploader_user_id = EXCLUDED.uploader_user_id
           AND seed_tracks.is_user_upload = TRUE
         RETURNING id, title, artist, album, genre, subgenre, mood, tag5, location`,
        [
          title.trim(), artistName, album || null,
          account.genre || null, account.subgenre || null, account.mood || null,
          account.sound_description || null, account.location || null,
          req.user.id, uploadedAudioUrl, uploadedCoverUrl,
          account.location_lat ?? null, account.location_lng ?? null,
          account.location_country || null, account.location_region || null,
        ]
      );

      const track = result.rows[0];
      if (!track) {
        // Title + artist already belongs to someone else's track
        fs.unlink(audioFile.path, () => {});
        if (coverFile) fs.unlink(coverFile.path, () => {});
        return res.status(409).json({ error: `A track called "${title.trim()}" by ${artistName} already exists.` });
      }
      const previous = previousFiles.rows[0];
      if (previous) {
        if (previous.uploaded_audio_url !== uploadedAudioUrl) deleteUploadedFile(previous.uploaded_audio_url);
        if (previous.uploaded_cover_url !== uploadedCoverUrl) deleteUploadedFile(previous.uploaded_cover_url);
      }
      res.status(201).json({
        track: {
          ...track,
          coverUrl: uploadedCoverUrl,
          audioUrl: uploadedAudioUrl,
        },
      });
    } catch (err) {
      console.error('Track upload error:', err);
      res.status(500).json({ error: 'Upload failed.' });
    }
  }
);

// A musician's own uploaded tracks — powers a "Your Uploads" row in My Music.
router.get('/tracks/mine', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, title, artist, album, genre, is_user_upload, uploaded_audio_url, uploaded_cover_url, created_at
       FROM seed_tracks
       WHERE uploader_user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );
    const tracks = result.rows.map(row => ({
      id: row.id,
      title: row.title,
      artist: row.artist,
      album: row.album,
      genre: row.genre,
      coverUrl: getCoverUrl(row),
      audioUrl: getAudioUrl(row),
    }));
    res.json({ tracks });
  } catch (err) {
    console.error('Get my uploads error:', err);
    res.status(500).json({ error: 'Failed to fetch your uploads.' });
  }
});

// Delete one of the current musician's own uploaded tracks. Ownership is checked
// via uploader_user_id so a musician can't delete another account's upload, and
// is_user_upload=true so this can never touch Andrew's imported catalog rows.
router.delete('/tracks/:id', requireAuth, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      `DELETE FROM seed_tracks
       WHERE id = $1 AND uploader_user_id = $2 AND is_user_upload = TRUE
       RETURNING uploaded_audio_url, uploaded_cover_url`,
      [id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Upload not found.' });
    }

    const { uploaded_audio_url, uploaded_cover_url } = result.rows[0];
    // Playlist rows store a copy of the track's URLs, so drop the ones
    // pointing at this upload instead of leaving dead entries in playlists.
    if (uploaded_audio_url) {
      await pool.query('DELETE FROM playlist_tracks WHERE audio_url = $1', [uploaded_audio_url]);
    }
    deleteUploadedFile(uploaded_audio_url);
    deleteUploadedFile(uploaded_cover_url);

    res.json({ success: true });
  } catch (err) {
    console.error('Delete upload error:', err);
    res.status(500).json({ error: 'Failed to delete upload.' });
  }
});

// Update one of the current musician's own uploaded tracks — title/album/genre
// and optionally a replacement cover image. Audio itself isn't replaceable here;
// re-uploading a fresh version is the path for that. Reuses the `upload` multer
// instance from the avatar endpoint above (images only, 5MB) with a 'cover' field,
// same pattern playlistRoutes.js uses for playlist covers.
router.put('/tracks/:id', requireAuth, limits.uploads, checkStorage, upload.single('cover'), verifyUploads, async (req, res) => {
  const { id } = req.params;
  const { genre } = req.body;
  const title = cleanLine(req.body.title, LIMITS.trackTitle);
  const album = cleanLine(req.body.album, LIMITS.album) || null;

  try {
    if (!title) return res.status(400).json({ error: 'Title is required.' });

    const ownCheck = await pool.query(
      `SELECT uploaded_cover_url FROM seed_tracks
       WHERE id = $1 AND uploader_user_id = $2 AND is_user_upload = TRUE`,
      [id, req.user.id]
    );
    if (ownCheck.rows.length === 0) return res.status(404).json({ error: 'Upload not found.' });

    const previousCoverUrl = ownCheck.rows[0].uploaded_cover_url;
    const uploadedCoverUrl = req.file
      ? `http://localhost:5000/uploads/${req.file.filename}`
      : previousCoverUrl;

    const result = await pool.query(
      `UPDATE seed_tracks
       SET title = $1, album = $2, genre = $3, uploaded_cover_url = $4
       WHERE id = $5 AND uploader_user_id = $6 AND is_user_upload = TRUE
       RETURNING id, title, artist, album, genre, is_user_upload, uploaded_audio_url, uploaded_cover_url`,
      [title.trim(), album || null, genre || null, uploadedCoverUrl, id, req.user.id]
    );

    const track = result.rows[0];
    // Replace, not accumulate: the old cover goes only after the update
    // succeeded, so a failed save never leaves the track pointing at nothing.
    if (req.file && previousCoverUrl !== uploadedCoverUrl) deleteUploadedFile(previousCoverUrl);
    res.json({
      track: {
        ...track,
        coverUrl: getCoverUrl(track),
        audioUrl: getAudioUrl(track),
      },
    });
  } catch (err) {
    if (err.code === '23505') { // unique_violation on seed_tracks(title, artist)
      return res.status(409).json({ error: 'You already have a track with that title.' });
    }
    console.error('Update upload error:', err);
    res.status(500).json({ error: 'Failed to update track.' });
  }
});

// ── Hot in Here — the station at 0 on the Radio dial: artists within 10 miles
// of the listener. The centre is the listener's own city when they have one
// (users.location_lat/lng, see migration 011) and San Francisco otherwise
// (geo.DEFAULT_HOME), so the station always has somewhere to broadcast from.
//
// The pool is every located track inside the radius: Ponytail musicians'
// uploads first (newest first — they're who the station is for), then catalog
// artists from the area, better-known tracks more likely to surface. No artist
// gets more than a handful of slots, so one big local catalog can't take over,
// and the listener's own uploads are left out. ──
const HOT_IN_HERE_LIMIT = 40;
const HOT_IN_HERE_PER_ARTIST = 4;

router.get('/radio/hot-in-here', requireAuth, async (req, res) => {
  try {
    const home = (await geo.userHome(req.user.id)) || geo.DEFAULT_HOME;
    const usingDefault = home === geo.DEFAULT_HOME;
    const distance = geo.distanceSql('st.location_lat', 'st.location_lng', '$2::float8', '$3::float8');

    const result = await pool.query(
      `SELECT * FROM (
         SELECT st.id, st.title, st.artist, st.album, st.genre, st.location,
                st.is_user_upload, st.uploaded_audio_url, st.uploaded_cover_url, st.cover, st.filename,
                st.created_at, st.popularity,
                u.username, u.display_name,
                ROW_NUMBER() OVER (
                  PARTITION BY lower(st.artist)
                  ORDER BY st.is_user_upload DESC NULLS LAST, RANDOM()
                ) AS artist_rank
         FROM seed_tracks st
         LEFT JOIN users u ON u.id = st.uploader_user_id
         WHERE st.location_lat IS NOT NULL
           AND ${distance} <= $4
           AND (st.uploader_user_id IS NULL OR st.uploader_user_id != $1)
       ) nearby
       WHERE artist_rank <= $5
       ORDER BY is_user_upload DESC NULLS LAST,
                CASE WHEN is_user_upload THEN EXTRACT(EPOCH FROM created_at) END DESC NULLS LAST,
                -- catalog: random, nudged toward more popular tracks
                (COALESCE(popularity, 0) + 20) * RANDOM() DESC
       LIMIT $6`,
      [req.user.id, home.lat, home.lng, geo.HOT_IN_HERE_RADIUS_MI, HOT_IN_HERE_PER_ARTIST, HOT_IN_HERE_LIMIT]
    );

    // ── Un-Goat: artists the listener never wants on this station ──
    const hotSettings = playableSettings((await getBuiltInSettings(req.user.id))['hot-in-here']);
    const excluded = new Set(hotSettings.ungoat.map(a => a.toLowerCase()));
    const ratings = await getUserRatings(req.user.id);
    const pool40 = result.rows
      .filter(row => !excluded.has((row.artist || '').toLowerCase()))
      .map(row => ({
        id: row.id,
        title: row.title,
        artist: row.artist,
        album: row.album,
        genre: row.genre,
        location: row.location,
        isUpload: !!row.is_user_upload,
        musicianUsername: row.username,
        musicianDisplayName: row.display_name,
        coverUrl: getCoverUrl(row),
        audioUrl: getAudioUrl(row),
      }));
    // Uploads stay ahead of the catalog; ratings reorder within each
    const tracks = [
      ...shapeByRatings(pool40.filter(t => t.isUpload), ratings),
      ...shapeByRatings(pool40.filter(t => !t.isUpload), ratings),
    ];

    res.json({
      location: home.label,
      // true while the listener has no city of their own and we assume San Francisco
      isDefaultLocation: usingDefault,
      radiusMiles: geo.HOT_IN_HERE_RADIUS_MI,
      tracks,
    });
  } catch (err) {
    console.error('Hot in here error:', err);
    res.status(500).json({ error: 'Failed to load Hot in Here.' });
  }
});

// ── A musician's personalized radio station — their own uploaded tracks, plus
// catalog tracks that match their profile's genre, subgenre, mood, or where this
// musician is listed as the similar artist (Tag 3). Customization comes later;
// for now this is the whole pool, unfiltered/unranked beyond the match itself. ──
router.get('/radio/my-station', requireAuth, async (req, res) => {
  try {
    const profileResult = await pool.query(
      `SELECT is_artist, display_name, username, genre, subgenre, mood
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    const profile = profileResult.rows[0];
    if (!profile?.is_artist) {
      return res.status(403).json({ error: 'Only artist accounts have a personalized station.' });
    }

    const artistName = profile.display_name || profile.username;

    const mapRow = (row) => ({
      id: row.id,
      title: row.title,
      artist: row.artist,
      album: row.album,
      genre: row.genre,
      subgenre: row.subgenre,
      mood: row.mood,
      coverUrl: getCoverUrl(row),
      audioUrl: getAudioUrl(row),
    });

    const ownTracksResult = await pool.query(
      `SELECT id, title, artist, album, genre, subgenre, mood,
              is_user_upload, uploaded_audio_url, uploaded_cover_url, cover, filename
       FROM seed_tracks
       WHERE uploader_user_id = $1 AND is_user_upload = TRUE
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    const matchedResult = await pool.query(
      `SELECT id, title, artist, album, genre, subgenre, mood, location_lat, location_lng,
              is_user_upload, uploaded_audio_url, uploaded_cover_url, cover, filename
       FROM seed_tracks
       WHERE artist != $1
         AND (
           ($2::text IS NOT NULL AND genre = $2)
           OR ($3::text IS NOT NULL AND subgenre = $3)
           OR ($4::text IS NOT NULL AND mood = $4)
           OR similar_artist = $1
         )
       ORDER BY random()
       LIMIT 40`,
      [artistName, profile.genre, profile.subgenre, profile.mood]
    );

    const myRatings = await getUserRatings(req.user.id);
    // The Station Panel fields add to the profile matches: Artist and Tags
    // widen the pool, the Goat comes round often, Un-Goats never play.
    const mySettings = playableSettings((await getBuiltInSettings(req.user.id))['your-station']);
    const muted = new Set(mySettings.ungoat.map(a => a.toLowerCase()));
    const notMuted = (t) => !muted.has((t.artist || '').toLowerCase());
    const fromFields = await goatModePool(mySettings, myRatings);
    const seen = new Set();
    // Your Station's city (if set) narrows the profile matches the same way
    const myCity = mySettings.city && Number.isFinite(mySettings.city.lat) ? mySettings.city : null;
    const profileRows = myCity
      ? matchedResult.rows.filter(r => r.location_lat != null
        && milesBetween(myCity.lat, myCity.lng, r.location_lat, r.location_lng) <= STATION_CITY_RADIUS_MI)
      : matchedResult.rows;
    const matched = [...fromFields.others, ...shapeByRatings(profileRows.map(mapRow), myRatings)]
      .filter(notMuted)
      .filter(t => t.artist !== artistName && (mySettings.goat || '').toLowerCase() !== (t.artist || '').toLowerCase())
      .filter(t => (seen.has(t.id) ? false : (seen.add(t.id), true)));
    res.json({
      artistName,
      genre: profile.genre,
      subgenre: profile.subgenre,
      mood: profile.mood,
      ownTracks: shapeByRatings(ownTracksResult.rows.map(mapRow), myRatings),
      matchedTracks: mixInGoat(matched, fromFields.goatTracks),
      settings: mySettings,
    });
  } catch (err) {
    console.error('My station error:', err);
    res.status(500).json({ error: 'Failed to build your station.' });
  }
});

// ─── Frequency-dial Radio tab ─ custom stations + GOAT/UN-GOAT ──────────────────────

// ─── Goat Mode ─ how the four Station Panel fields turn into a queue ──────────
//   Artist   plays music that sounds like them: artists tagged as similar to
//            them, the artists they are tagged as similar to, and their
//            subgenre. Their own tracks are in the mix but get no special place.
//   Tags     each tag a track carries (genre, subgenre, mood, tag5) adds to it.
//   Goat     nudges the mix the way Artist does, at a lighter weight, and the
//            Goat's own tracks are dealt in at a fixed rhythm: about 1 in 3.
//   Un-Goat  those artists never play.
const MAX_STATION_TAGS = 8;
const MAX_STATION_UNGOATS = 25;
const STATION_QUEUE_OTHERS = 30;
const GOAT_EVERY = 3;

const cleanText = (v) => (typeof v === 'string' ? v.trim().slice(0, 255) : '');
const cleanList = (v, max) => {
  const seen = new Set();
  const out = [];
  (Array.isArray(v) ? v : []).forEach((item) => {
    const text = cleanText(item);
    if (!text || seen.has(text.toLowerCase())) return;
    seen.add(text.toLowerCase());
    out.push(text);
  });
  return out.slice(0, max);
};
// Whatever arrives (a request body, a JSON column) → the four fields, tidy
const STATION_MODES = ['goat', 'pony', 'duck'];
// A station's city: { id, label, lat, lng } or null. What arrives from the app
// only needs the id; resolveStationCity looks the rest up in places.
const STATION_CITY_RADIUS_MI = geo.CITY_RADIUS_MI;
const cleanCity = (raw) => {
  const id = parseInt(raw?.id, 10);
  if (!id) return null;
  const lat = Number(raw.lat);
  const lng = Number(raw.lng);
  return {
    id,
    label: cleanText(raw.label) || null,
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
  };
};
async function resolveStationCity(city) {
  if (!city?.id) return null;
  const r = await pool.query(`SELECT * FROM places WHERE id = $1 AND kind = 'city'`, [city.id]);
  const p = r.rows[0];
  if (!p) return null;
  return { id: p.id, label: geo.cityLabel(p), lat: p.lat, lng: p.lng };
}
const milesBetween = (aLat, aLng, bLat, bLng) => {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2
    + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
};
const cleanStationSettings = (raw) => ({
  artist: cleanText(raw?.artist) || null,
  tags: cleanList(raw?.tags, MAX_STATION_TAGS),
  goat: cleanText(raw?.goat) || null,
  ungoat: cleanList(raw?.ungoat, MAX_STATION_UNGOATS),
  mode: STATION_MODES.includes(raw?.mode) ? raw.mode : 'goat',
  city: cleanCity(raw?.city),
});
// What actually shapes the queue. Pony Mode is Artist and Tags only; Duck
// Mode is Goat and Un-Goat only. The fields a mode leaves out stay saved on
// the station and sit out until a mode that uses them is back.
const playableSettings = (st) => {
  if (st.mode === 'pony') return { ...st, goat: null, ungoat: [] };
  if (st.mode === 'duck') return { ...st, artist: null, tags: [] };
  return st;
};
// Does the station have anything to play from in its mode? (Un-Goat alone
// only removes.) settingsHaveAnySource asks the same across every mode.
const settingsHaveAnySource = (st) => !!(st.artist || st.goat || st.tags.length);
const settingsHaveSound = (st) => { const p = playableSettings(st); return !!(p.artist || p.goat || p.tags.length); };
const stationRowSettings = (row) => cleanStationSettings({
  artist: row.seed_artist, tags: row.tags, goat: row.goat_artist, ungoat: row.ungoat_artists, mode: row.mode,
  city: row.city_place_id ? { id: row.city_place_id, label: row.city_label, lat: row.city_lat, lng: row.city_lng } : null,
});

// The built-in stations' fields, saved on the user. Hot in Here only takes Un-Goat.
async function getBuiltInSettings(userId) {
  const result = await pool.query(`SELECT radio_station_settings FROM users WHERE id = $1`, [userId]);
  const saved = result.rows[0]?.radio_station_settings || {};
  return {
    'hot-in-here': { ...cleanStationSettings(saved['hot-in-here']), artist: null, tags: [], goat: null, city: null },
    'your-station': {
      ...cleanStationSettings(saved['your-station']),
      // Where the listener has moved Your Station on the dial, if they have
      position: Number(saved['your-station']?.position) || null,
    },
  };
}

// ─── Frequencies ─ a station can sit anywhere from 1.0 to 99.9 μHz that isn't
// within FREQUENCY_GAP of another station on the listener's dial. Hot in Here
// owns the start of the dial and never moves. ──
const FREQUENCY_MIN = 1;
const FREQUENCY_MAX = 99.9;
const FREQUENCY_GAP = 1;
const HOT_IN_HERE_FREQUENCY = 0.1;
const YOUR_STATION_FREQUENCY = 50;

// → { position } rounded to 0.1, or { error, status } when it can't be used.
// exceptId is the station being moved, so it doesn't block itself.
async function checkFrequency(userId, raw, exceptId = null) {
  const position = Math.round(Number(raw) * 10) / 10;
  if (!Number.isFinite(position) || position < FREQUENCY_MIN || position > FREQUENCY_MAX) {
    return { status: 400, error: `Pick a frequency from ${FREQUENCY_MIN.toFixed(1)} to ${FREQUENCY_MAX}.` };
  }
  const taken = [{ name: 'Hot in Here', position: HOT_IN_HERE_FREQUENCY }];
  const userResult = await pool.query(
    `SELECT is_artist, radio_station_styles, radio_station_settings FROM users WHERE id = $1`, [userId]
  );
  const me = userResult.rows[0] || {};
  if (me.is_artist && !me.radio_station_styles?.['your-station']?.hidden && exceptId !== 'your-station') {
    taken.push({
      name: me.radio_station_styles?.['your-station']?.name || 'Your Station',
      position: Number(me.radio_station_settings?.['your-station']?.position) || YOUR_STATION_FREQUENCY,
    });
  }
  const others = await pool.query(`SELECT id, name, position FROM radio_stations WHERE user_id = $1`, [userId]);
  others.rows.forEach(row => { if (row.id !== exceptId) taken.push({ name: row.name, position: row.position }); });

  const blocker = taken.find(t => Math.abs(t.position - position) < FREQUENCY_GAP - 0.05);
  if (blocker) {
    return { status: 409, error: `${blocker.name} is already at ${Number(blocker.position).toFixed(1)} μHz. Pick a spot at least ${FREQUENCY_GAP} μHz away.` };
  }
  return { position };
}

const STATION_TRACK_COLUMNS = `id, title, artist, album, genre, subgenre, mood,
  is_user_upload, uploaded_audio_url, uploaded_cover_url, cover, filename`;
const mapStationRow = (row) => ({
  id: row.id,
  title: row.title,
  artist: row.artist,
  album: row.album,
  genre: row.genre,
  subgenre: row.subgenre,
  mood: row.mood,
  coverUrl: getCoverUrl(row),
  audioUrl: getAudioUrl(row),
});

// The two halves of a Goat Mode queue: the Goat's own tracks, and everything
// else the fields call for, already in play order.
async function goatModePool(savedSettings, ratings) {
  const settings = playableSettings(savedSettings);
  if (!settingsHaveSound(settings)) return { others: [], goatTracks: [] };
  const artist = settings.artist ? settings.artist.toLowerCase() : null;
  const goat = settings.goat ? settings.goat.toLowerCase() : null;
  const tags = settings.tags.map(t => t.toLowerCase());
  const ungoat = settings.ungoat.map(a => a.toLowerCase());
  // A station city keeps the mix to artists within 25 miles of it
  const cityLat = Number.isFinite(settings.city?.lat) ? settings.city.lat : null;
  const cityLng = Number.isFinite(settings.city?.lng) ? settings.city.lng : null;
  const disliked = (t) => ratings && ratings.get(ratingKey(t.title, t.artist)) === -1;
  const liked = (t) => ratings && ratings.get(ratingKey(t.title, t.artist)) === 1;

  const result = await pool.query(
    `WITH a_sim AS (SELECT DISTINCT lower(similar_artist) AS a FROM seed_tracks WHERE lower(artist) = $1 AND similar_artist IS NOT NULL),
          a_sub AS (SELECT DISTINCT lower(subgenre) AS s FROM seed_tracks WHERE lower(artist) = $1 AND subgenre IS NOT NULL),
          g_sim AS (SELECT DISTINCT lower(similar_artist) AS a FROM seed_tracks WHERE lower(artist) = $2 AND similar_artist IS NOT NULL),
          g_sub AS (SELECT DISTINCT lower(subgenre) AS s FROM seed_tracks WHERE lower(artist) = $2 AND subgenre IS NOT NULL),
          scored AS (
            SELECT ${STATION_TRACK_COLUMNS},
              (CASE WHEN lower(artist) = $1 THEN 3 ELSE 0 END)
              + (CASE WHEN lower(similar_artist) = $1 THEN 4 ELSE 0 END)
              + (CASE WHEN lower(artist) IN (SELECT a FROM a_sim) THEN 4 ELSE 0 END)
              + (CASE WHEN lower(subgenre) IN (SELECT s FROM a_sub) THEN 2 ELSE 0 END)
              + (CASE WHEN lower(similar_artist) = $2 THEN 2 ELSE 0 END)
              + (CASE WHEN lower(artist) IN (SELECT a FROM g_sim) THEN 2 ELSE 0 END)
              + (CASE WHEN lower(subgenre) IN (SELECT s FROM g_sub) THEN 1 ELSE 0 END)
              + 3 * (SELECT COUNT(*) FROM unnest($3::text[]) AS tag
                     WHERE tag IN (lower(genre), lower(subgenre), lower(mood), lower(tag5)))
              AS score
            FROM seed_tracks
            WHERE NOT (lower(artist) = ANY($4::text[]))
              AND ($2::text IS NULL OR lower(artist) <> $2)
              AND ($5::float8 IS NULL OR (location_lat IS NOT NULL
                   AND ${geo.distanceSql('location_lat', 'location_lng', '$5::float8', '$6::float8')} <= $7::float8))
          ),
          ranked AS (
            SELECT *, ROW_NUMBER() OVER (PARTITION BY lower(artist) ORDER BY RANDOM()) AS artist_rank
            FROM scored WHERE score > 0
          )
     SELECT * FROM ranked WHERE artist_rank <= 4
     ORDER BY score * (0.4 + RANDOM()) DESC
     LIMIT 90`,
    [artist, goat, tags, ungoat, cityLat, cityLng, STATION_CITY_RADIUS_MI]
  );

  // Strongest matches lead, with enough chance in it that no two visits to
  // the station sound the same; a thumbs up lifts a track, a thumbs down drops it
  const others = result.rows
    .filter(row => !disliked(row))
    .map(row => ({ row, weight: Number(row.score) * (0.4 + Math.random()) * (liked(row) ? 1.6 : 1) }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, STATION_QUEUE_OTHERS)
    .map(({ row }) => mapStationRow(row));
  spreadArtists(others);

  let goatTracks = [];
  if (goat && !ungoat.includes(goat)) {
    const goatResult = await pool.query(
      `SELECT ${STATION_TRACK_COLUMNS} FROM seed_tracks WHERE lower(artist) = $1 ORDER BY RANDOM() LIMIT 40`,
      [goat]
    );
    goatTracks = shapeByRatings(goatResult.rows.map(mapStationRow), ratings);
  }
  return { others, goatTracks };
}

// Keep one artist from playing twice in a row where the queue allows it:
// a track that would repeat the artist before it trades places with the next
// track further on that wouldn't.
function spreadArtists(tracks) {
  const same = (a, b) => (a.artist || '').toLowerCase() === (b.artist || '').toLowerCase();
  for (let i = 1; i < tracks.length; i += 1) {
    if (!same(tracks[i], tracks[i - 1])) continue;
    const swap = tracks.findIndex((t, j) => j > i && !same(t, tracks[i - 1]));
    if (swap === -1) break;
    [tracks[i], tracks[swap]] = [tracks[swap], tracks[i]];
  }
  return tracks;
}

// Deal the Goat's tracks into the queue: one to open, then one after every
// couple of other tracks, for as long as there are Goat tracks left to play.
function mixInGoat(others, goatTracks) {
  if (!goatTracks.length) return others;
  if (!others.length) return goatTracks;
  const queue = [];
  const rest = [...others];
  const goats = [...goatTracks];
  while (rest.length || goats.length) {
    if (goats.length) queue.push(goats.shift());
    for (let i = 0; i < GOAT_EVERY - 1 && rest.length; i += 1) queue.push(rest.shift());
    if (!rest.length) break;
  }
  return queue;
}

async function buildGoatModeQueue(settings, ratings) {
  const { others, goatTracks } = await goatModePool(settings, ratings);
  return mixInGoat(others, goatTracks);
}

// The listener's thumbs, keyed by track, for shaping a station's queue.
async function getUserRatings(userId) {
  const result = await pool.query(
    `SELECT track_title, artist, rating FROM user_play_history
     WHERE user_id = $1 AND rating IS NOT NULL`,
    [userId]
  );
  const ratings = new Map();
  result.rows.forEach(r => ratings.set(ratingKey(r.track_title, r.artist), r.rating));
  return ratings;
}
const ratingKey = (title, artist) => `${(title || '').toLowerCase()}|${(artist || '').toLowerCase()}`;

// Thumbs-down tracks never play; thumbs-up tracks move to the front of the
// group they are in. Everything else keeps its order.
function shapeByRatings(tracks, ratings) {
  if (!ratings || ratings.size === 0) return tracks;
  const liked = [];
  const rest = [];
  tracks.forEach(t => {
    const rating = ratings.get(ratingKey(t.title, t.artist));
    if (rating === -1) return;
    (rating === 1 ? liked : rest).push(t);
  });
  return [...liked, ...rest];
}

// The current UN-GOAT exclusion set for a user ─ empty unless they've toggled
// GOAT mode to 'ungoat', in which case it's their goat_artist plus everyone
// similar_artist-matched to that artist.
async function getExcludedArtists(userId) {
  const userResult = await pool.query(
    `SELECT goat_artist, goat_mode FROM users WHERE id = $1`,
    [userId]
  );
  const { goat_artist, goat_mode } = userResult.rows[0] || {};
  if (!goat_artist || goat_mode !== 'ungoat') return [];

  const similarResult = await pool.query(
    `SELECT DISTINCT artist FROM seed_tracks WHERE similar_artist = $1`,
    [goat_artist]
  );
  return [goat_artist, ...similarResult.rows.map(r => r.artist)];
}

const stationJson = (row) => ({
  id: row.id,
  name: row.name,
  seedArtist: row.seed_artist,
  hue: row.hue,
  position: row.position,
  settings: stationRowSettings(row),
});

// List the user's custom stations plus their GOAT/UN-GOAT slot ─ metadata only
// (name/seedArtist/hue/position); a station's actual track pool is fetched
// lazily, only once the user tunes to it (see the two /tracks endpoints below).
router.get('/radio/stations', requireAuth, async (req, res) => {
  try {
    const stationsResult = await pool.query(
      `SELECT id, name, seed_artist, tags, goat_artist, ungoat_artists, mode, city_place_id, city_label, city_lat, city_lng, hue, position, created_at
       FROM radio_stations WHERE user_id = $1 ORDER BY created_at ASC`,
      [req.user.id]
    );
    const userResult = await pool.query(
      `SELECT goat_artist, goat_mode, radio_station_styles FROM users WHERE id = $1`,
      [req.user.id]
    );
    const { goat_artist, goat_mode, radio_station_styles } = userResult.rows[0] || {};

    res.json({
      stations: stationsResult.rows.map(stationJson),
      // The built-in stations' Station Panel fields, by station id
      settings: await getBuiltInSettings(req.user.id),
      goat: { artist: goat_artist || null, mode: goat_mode || 'goat' },
      // Sign font + color per station id (built-ins included) — see migration 012
      styles: radio_station_styles || {},
    });
  } catch (err) {
    console.error('List stations error:', err);
    res.status(500).json({ error: 'Failed to load stations.' });
  }
});

// Create a custom station ─ seeded from one artist, auto-populated with their
// catalog + similar-artist matches. hue/position are assigned once here so the
// station's dial blip stays put between sessions.
router.post('/radio/stations', requireAuth, async (req, res) => {
  const { name } = req.body;
  const settings = cleanStationSettings({ ...(req.body.settings || {}), artist: req.body.settings?.artist ?? req.body.seedArtist });
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Give the station a name.' });
  }
  settings.city = await resolveStationCity(settings.city);
  if (!settingsHaveSound(settings)) {
    return res.status(400).json({
      error: settings.mode === 'pony'
        ? 'Pony Mode plays from the Artist and Tags, so pick one of those.'
        : settings.mode === 'duck'
          ? 'Duck Mode plays from the Goat, so pick one.'
          : 'Pick an artist, a tag or a Goat for the station to play from.',
    });
  }

  try {
    const existingCount = await pool.query(
      `SELECT COUNT(*) FROM radio_stations WHERE user_id = $1`,
      [req.user.id]
    );
    const count = parseInt(existingCount.rows[0].count, 10);
    // Spread stations across the dial (avoiding the built-in stations' fixed
    // spots at the far left/center/far right), with a little jitter so
    // stations created back-to-back don't land exactly on top of each other.
    let position = Math.min(88, 12 + ((count * 19) % 76) + Math.random() * 5);
    // A frequency the listener chose wins, as long as the spot is free
    if (req.body.position !== undefined && req.body.position !== null) {
      const checked = await checkFrequency(req.user.id, req.body.position);
      if (checked.error) return res.status(checked.status).json({ error: checked.error });
      position = checked.position;
    } else {
      // None chosen: start from the spread-out guess and walk to a free spot
      for (let tries = 0; tries < 99; tries += 1) {
        const candidate = FREQUENCY_MIN + ((position - FREQUENCY_MIN + tries * 1.3) % (FREQUENCY_MAX - FREQUENCY_MIN));
        const checked = await checkFrequency(req.user.id, candidate);
        if (!checked.error) { position = checked.position; break; }
      }
    }
    const hue = Math.floor(Math.random() * 360);

    const result = await pool.query(
      `INSERT INTO radio_stations (user_id, name, seed_artist, tags, goat_artist, ungoat_artists, hue, position, mode,
                                   city_place_id, city_label, city_lat, city_lng)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id, name, seed_artist, tags, goat_artist, ungoat_artists, mode, city_place_id, city_label, city_lat, city_lng, hue, position`,
      [req.user.id, name.trim().slice(0, 100), settings.artist, settings.tags, settings.goat, settings.ungoat, hue, position, settings.mode,
       settings.city?.id || null, settings.city?.label || null, settings.city?.lat ?? null, settings.city?.lng ?? null]
    );

    res.json({ station: stationJson(result.rows[0]) });
  } catch (err) {
    console.error('Create station error:', err);
    res.status(500).json({ error: 'Failed to create station.' });
  }
});

// Restyle a station's sign (font + color) and rename it. :id is a custom
// station's uuid or one of the built-in ids. Hot in Here is the one station
// that never changes its name and can't be deleted. Your Station and GOAT
// have no radio_stations row, so their custom name (and whether the listener
// has removed them from the dial) lives beside their style in
// users.radio_station_styles: { font, color, name? } or { hidden: true }.
const BUILT_IN_STATION_IDS = ['hot-in-here', 'your-station', 'goat'];
const LOCKED_STATION_ID = 'hot-in-here';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

router.put('/radio/stations/:id/style', requireAuth, async (req, res) => {
  const { id } = req.params;
  const { font, color, name } = req.body || {};
  const isBuiltIn = BUILT_IN_STATION_IDS.includes(id);

  if (!isBuiltIn && !UUID_RE.test(id)) {
    return res.status(404).json({ error: 'Station not found.' });
  }
  if (typeof font !== 'string' || !/^[A-Za-z0-9 ]{1,60}$/.test(font)) {
    return res.status(400).json({ error: 'Pick a font.' });
  }
  if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color)) {
    return res.status(400).json({ error: 'Pick a color.' });
  }

  try {
    let station = null;
    if (!isBuiltIn) {
      const trimmedName = typeof name === 'string' ? name.trim().slice(0, 100) : '';
      const result = await pool.query(
        `UPDATE radio_stations SET name = COALESCE(NULLIF($3, ''), name)
         WHERE id = $1 AND user_id = $2
         RETURNING id, name, seed_artist, tags, goat_artist, ungoat_artists, mode, city_place_id, city_label, city_lat, city_lng, hue, position`,
        [id, req.user.id, trimmedName]
      );
      const row = result.rows[0];
      if (!row) return res.status(404).json({ error: 'Station not found.' });
      station = stationJson(row);
    }

    const style = { font, color: color.toLowerCase() };
    // A built-in's own name; leaving it blank goes back to the automatic one.
    // Saving a style also puts a removed built-in back on the dial.
    if (isBuiltIn && id !== LOCKED_STATION_ID) {
      const customName = typeof name === 'string' ? name.trim().slice(0, 100) : '';
      if (customName) style.name = customName;
    }
    const styles = await pool.query(
      `UPDATE users SET radio_station_styles = COALESCE(radio_station_styles, '{}'::jsonb) || jsonb_build_object($2::text, $3::jsonb)
       WHERE id = $1 RETURNING radio_station_styles`,
      [req.user.id, id, JSON.stringify(style)]
    );
    res.json({ style, station, styles: styles.rows[0]?.radio_station_styles || {} });
  } catch (err) {
    console.error('Style station error:', err);
    res.status(500).json({ error: 'Failed to save the station style.' });
  }
});

// Delete a station. Custom stations lose their row; Your Station and GOAT
// are taken off the dial (and GOAT lets go of its artist, which also ends any
// UN-GOAT muting). Hot in Here can't be deleted.
router.delete('/radio/stations/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  if (id === LOCKED_STATION_ID) {
    return res.status(403).json({ error: 'Hot in Here cannot be deleted.' });
  }
  if (!BUILT_IN_STATION_IDS.includes(id) && !UUID_RE.test(id)) {
    return res.status(404).json({ error: 'Station not found.' });
  }
  try {
    if (BUILT_IN_STATION_IDS.includes(id)) {
      const result = await pool.query(
        `UPDATE users SET
           radio_station_styles = COALESCE(radio_station_styles, '{}'::jsonb) || jsonb_build_object($2::text, '{"hidden": true}'::jsonb),
           goat_artist = CASE WHEN $2 = 'goat' THEN NULL ELSE goat_artist END,
           goat_mode = CASE WHEN $2 = 'goat' THEN 'goat' ELSE goat_mode END
         WHERE id = $1
         RETURNING radio_station_styles, goat_artist, goat_mode`,
        [req.user.id, id]
      );
      const row = result.rows[0] || {};
      return res.json({
        success: true,
        styles: row.radio_station_styles || {},
        goat: { artist: row.goat_artist || null, mode: row.goat_mode || 'goat' },
      });
    }
    const result = await pool.query(
      `DELETE FROM radio_stations WHERE id = $1 AND user_id = $2 RETURNING id`,
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Station not found.' });
    }
    // Drop the deleted station's saved sign style too
    await pool.query(
      `UPDATE users SET radio_station_styles = COALESCE(radio_station_styles, '{}'::jsonb) - $2::text WHERE id = $1`,
      [req.user.id, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Delete station error:', err);
    res.status(500).json({ error: 'Failed to delete station.' });
  }
});

// Save a station's four Station Panel fields. A custom station must keep
// something to play from; Hot in Here only takes Un-Goat.
router.put('/radio/stations/:id/settings', requireAuth, async (req, res) => {
  const { id } = req.params;
  let settings = cleanStationSettings(req.body || {});
  try {
    settings.city = await resolveStationCity(settings.city);
    if (id === 'hot-in-here' || id === 'your-station') {
      if (id === 'hot-in-here') settings = { ...settings, artist: null, tags: [], goat: null, city: null };
      await pool.query(
        // merged over what's there, so Your Station keeps its frequency
        `UPDATE users SET radio_station_settings = COALESCE(radio_station_settings, '{}'::jsonb)
           || jsonb_build_object($2::text, COALESCE(radio_station_settings -> $2::text, '{}'::jsonb) || $3::jsonb)
         WHERE id = $1`,
        [req.user.id, id, JSON.stringify(settings)]
      );
      return res.json({ settings, builtIn: await getBuiltInSettings(req.user.id) });
    }
    if (!UUID_RE.test(id)) return res.status(404).json({ error: 'Station not found.' });
    // Needs something to play from in some mode. A station may sit in a mode
    // its fields don't feed yet (it just plays nothing until they do), so the
    // mode icon can always be tapped through.
    if (!settingsHaveAnySource(settings)) {
      return res.status(400).json({ error: 'A station needs an artist, a tag or a Goat to play from.' });
    }
    const result = await pool.query(
      `UPDATE radio_stations SET seed_artist = $3, tags = $4, goat_artist = $5, ungoat_artists = $6, mode = $7,
         city_place_id = $8, city_label = $9, city_lat = $10, city_lng = $11
       WHERE id = $1 AND user_id = $2
       RETURNING id, name, seed_artist, tags, goat_artist, ungoat_artists, mode, city_place_id, city_label, city_lat, city_lng, hue, position`,
      [id, req.user.id, settings.artist, settings.tags, settings.goat, settings.ungoat, settings.mode,
        settings.city?.id || null, settings.city?.label || null, settings.city?.lat ?? null, settings.city?.lng ?? null]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Station not found.' });
    res.json({ settings, station: stationJson(result.rows[0]) });
  } catch (err) {
    console.error('Station settings error:', err);
    res.status(500).json({ error: 'Failed to save the station.' });
  }
});

// Move a station to another frequency. Hot in Here stays where it is.
router.put('/radio/stations/:id/position', requireAuth, async (req, res) => {
  const { id } = req.params;
  if (id === LOCKED_STATION_ID) {
    return res.status(403).json({ error: 'Hot in Here always sits at the start of the dial.' });
  }
  if (id !== 'your-station' && !UUID_RE.test(id)) return res.status(404).json({ error: 'Station not found.' });
  try {
    const checked = await checkFrequency(req.user.id, req.body?.position, id);
    if (checked.error) return res.status(checked.status).json({ error: checked.error });

    if (id === 'your-station') {
      await pool.query(
        `UPDATE users SET radio_station_settings = COALESCE(radio_station_settings, '{}'::jsonb)
           || jsonb_build_object('your-station', COALESCE(radio_station_settings -> 'your-station', '{}'::jsonb) || jsonb_build_object('position', $2::float8))
         WHERE id = $1`,
        [req.user.id, checked.position]
      );
      return res.json({ position: checked.position, builtIn: await getBuiltInSettings(req.user.id) });
    }
    const result = await pool.query(
      `UPDATE radio_stations SET position = $3 WHERE id = $1 AND user_id = $2
       RETURNING id, name, seed_artist, tags, goat_artist, ungoat_artists, mode, city_place_id, city_label, city_lat, city_lng, hue, position`,
      [id, req.user.id, checked.position]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Station not found.' });
    res.json({ position: checked.position, station: stationJson(result.rows[0]) });
  } catch (err) {
    console.error('Station frequency error:', err);
    res.status(500).json({ error: 'Failed to save the frequency.' });
  }
});

// Tag suggestions for the Station Panel's Tags field: every genre, subgenre,
// mood and tag5 in the catalog that contains what was typed, tags that start
// with it first, then the ones on the most tracks.
router.get('/radio/tags', requireAuth, async (req, res) => {
  const q = cleanText(req.query.q).toLowerCase();
  if (!q) return res.json({ tags: [] });
  try {
    const result = await pool.query(
      `SELECT MIN(tag) AS name, COUNT(*) AS tracks FROM (
         SELECT genre AS tag FROM seed_tracks
         UNION ALL SELECT subgenre FROM seed_tracks
         UNION ALL SELECT mood FROM seed_tracks
         UNION ALL SELECT tag5 FROM seed_tracks
       ) all_tags
       WHERE tag IS NOT NULL AND btrim(tag) <> '' AND lower(tag) LIKE '%' || $1 || '%'
       GROUP BY lower(tag)
       ORDER BY (lower(tag) LIKE $1 || '%') DESC, COUNT(*) DESC
       LIMIT 8`,
      [q]
    );
    res.json({ tags: result.rows.map(r => ({ id: r.name, name: r.name, tracks: Number(r.tracks) })) });
  } catch (err) {
    console.error('Tag search error:', err);
    res.status(500).json({ error: 'Search failed', tags: [] });
  }
});

// A custom station's queue, built from its Station Panel fields
router.get('/radio/stations/:id/tracks', requireAuth, async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'Station not found.' });
    const stationResult = await pool.query(
      `SELECT id, name, seed_artist, tags, goat_artist, ungoat_artists, mode, city_place_id, city_label, city_lat, city_lng, hue, position FROM radio_stations
       WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    const station = stationResult.rows[0];
    if (!station) {
      return res.status(404).json({ error: 'Station not found.' });
    }

    const tracks = await buildGoatModeQueue(stationRowSettings(station), await getUserRatings(req.user.id));
    res.json({ station: stationJson(station), tracks });
  } catch (err) {
    console.error('Station tracks error:', err);
    res.status(500).json({ error: 'Failed to load station tracks.' });
  }
});

// Set (or change) the GOAT / UN-GOAT slot ─ one seed artist, toggled between
// "play them + similar most" (goat) and "never play them or anyone similar,
// anywhere in Radio" (ungoat, enforced via getExcludedArtists above).
router.put('/radio/goat', requireAuth, async (req, res) => {
  const { artist, mode } = req.body;
  if (mode !== undefined && mode !== 'goat' && mode !== 'ungoat') {
    return res.status(400).json({ error: 'mode must be "goat" or "ungoat".' });
  }

  try {
    const fields = [];
    const values = [];
    let i = 1;
    if (artist !== undefined) { fields.push(`goat_artist = $${i++}`); values.push(artist || null); }
    // Picking a GOAT puts the station back on the dial if it had been removed
    if (artist) fields.push(`radio_station_styles = COALESCE(radio_station_styles, '{}'::jsonb) #- '{goat,hidden}'`);
    if (mode !== undefined) { fields.push(`goat_mode = $${i++}`); values.push(mode); }
    if (fields.length === 0) {
      return res.status(400).json({ error: 'Nothing to update.' });
    }
    values.push(req.user.id);

    const result = await pool.query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = $${i} RETURNING goat_artist, goat_mode`,
      values
    );
    res.json({ goat: { artist: result.rows[0].goat_artist, mode: result.rows[0].goat_mode } });
  } catch (err) {
    console.error('Set GOAT error:', err);
    res.status(500).json({ error: 'Failed to update GOAT station.' });
  }
});

// The GOAT station's track pool ─ only meaningful in 'goat' mode; in 'ungoat'
// mode this station plays nothing (its whole purpose there is exclusion, applied
// to every other station via getExcludedArtists).
router.get('/radio/goat/tracks', requireAuth, async (req, res) => {
  try {
    const userResult = await pool.query(
      `SELECT goat_artist, goat_mode FROM users WHERE id = $1`,
      [req.user.id]
    );
    const { goat_artist, goat_mode } = userResult.rows[0] || {};
    if (!goat_artist) {
      return res.json({ artist: null, mode: goat_mode || 'goat', tracks: [] });
    }
    if (goat_mode === 'ungoat') {
      return res.json({ artist: goat_artist, mode: 'ungoat', tracks: [] });
    }

    const tracks = await buildGoatModeQueue(cleanStationSettings({ goat: goat_artist }), await getUserRatings(req.user.id));
    res.json({ artist: goat_artist, mode: 'goat', tracks });
  } catch (err) {
    console.error('GOAT tracks error:', err);
    res.status(500).json({ error: 'Failed to load GOAT station.' });
  }
});


// Email/password registration
router.post('/register', limits.signup, register);

// Can this username be used? Called while someone types on the signup's username
// step. Same rules as register (services/usernames.js). Rate limited like the
// artist name check; usernames are public, so this reveals nothing private.
router.post('/check-username', limits.nameCheck, async (req, res) => {
  try {
    const username = await assertUsernameAvailable(String(req.body?.username || '').slice(0, 60));
    res.json({ available: true, username });
  } catch (err) {
    if (err instanceof NameError) return res.json({ available: false, code: err.code, message: err.message });
    console.error('Check username error:', err);
    res.status(500).json({ error: 'Could not check that username.' });
  }
});

// Can this artist name be used? Called from the musician signup's name step so a
// reserved or taken name is caught there, not at the end of signup. Same rules
// as register (services/artistIdentity.js). Artist names are public anyway, so
// answering this reveals nothing private.
router.post('/check-artist-name', limits.nameCheck, async (req, res) => {
  const name = cleanLine(req.body?.name, LIMITS.displayName);
  if (!name) return res.status(400).json({ error: 'Please enter a name.' });
  try {
    await assertNameAvailable(name, { isArtist: true });
    res.json({ available: true });
  } catch (err) {
    if (err instanceof NameError) {
      return res.json({ available: false, code: err.code, message: err.message });
    }
    console.error('Check artist name error:', err);
    res.status(500).json({ error: 'Could not check that name.' });
  }
});

// Email/password login
router.post('/login',
  limits.loginByAddress,
  limits.loginByEmailAndAddress,
  limits.loginByEmail,
  passport.authenticate('local', { session: false }),
  login
);

// Get current user (protected route)
router.get('/me', requireAuth, getMe);

// Update profile — favorite_artists (listener taste picker) plus, now, the
// same fields the musician onboarding flow collects (display_name/artist name,
// location, genre, subgenre, mood, sound_description), so EditProfilePanel can
// let an artist fix a typo or change their answers after signup without
// deleting and recreating the account. The SET clause is built dynamically from
// whichever fields are actually present in the body, so this one endpoint still
// works unchanged for the listener's favorite-artists-only update. ──
// requireAuth in front so deleted and suspended accounts are refused here too
router.put('/update-profile', requireAuth, async (req, res) => {
  try {
    // requireAuth already checked the token and the account (SR-11, SR-50)
    const decoded = req.user;
    const {
      favorite_artists, genre, subgenre, mood, sound_description,
    } = req.body;
    // One line, no hidden characters, length-capped (SR-61, SR-62)
    const display_name = req.body.display_name === undefined ? undefined
      : (req.body.display_name === null ? null : cleanLine(req.body.display_name, LIMITS.displayName));
    const location = req.body.location === undefined ? undefined
      : (req.body.location === null ? null : cleanLine(req.body.location, LIMITS.location));

    const fields = [];
    const values = [];
    let i = 1;

    if (favorite_artists !== undefined) {
      fields.push(`favorite_artists = $${i++}`);
      values.push(JSON.stringify(favorite_artists));
    }
    if (display_name !== undefined) {
      // Verified artists keep the name they were verified under, and nobody can
      // rename themselves into a catalog artist or another artist on Ponytail.
      const { rows: [me] } = await pool.query(
        'SELECT username, display_name, is_artist, artist_verified FROM users WHERE id = $1',
        [decoded.id]
      );
      if (!me) return res.status(404).json({ error: 'Account not found.' });
      const current = effectiveName(me.display_name, me.username);
      const next = effectiveName(display_name, me.username);
      if (next !== current) {
        if (me.artist_verified) {
          return res.status(403).json({
            error: "Your artist name is locked because your account is verified. To change it, contact the Ponytail team.",
            code: 'NAME_LOCKED',
          });
        }
        await assertNameAvailable(next, { isArtist: me.is_artist, userId: decoded.id });
      }
      fields.push(`display_name = $${i++}`);
      values.push(display_name?.trim() || null);
    }
    if (location !== undefined) {
      fields.push(`location = $${i++}`);
      values.push(location?.trim() || null);
    }
    if (genre !== undefined) {
      fields.push(`genre = $${i++}`);
      values.push(genre || null);
    }
    if (subgenre !== undefined) {
      fields.push(`subgenre = $${i++}`);
      values.push(subgenre || null);
    }
    if (mood !== undefined) {
      fields.push(`mood = $${i++}`);
      values.push(mood || null);
    }
    if (sound_description !== undefined) {
      // Same 30-char cap enforced at signup (register in authController.js) — backstopped
      // here too in case a caller skips the form's own maxLength.
      fields.push(`sound_description = $${i++}`);
      values.push(sound_description ? sound_description.trim().slice(0, 30) : null);
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'No fields to update.' });
    }

    values.push(decoded.id);
    await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = $${i}`, values);

    res.json({ success: true });
  } catch (err) {
    if (sendNameError(res, err)) return;
    if (err.code === '23505') return res.status(409).json({ error: 'An artist on Ponytail already uses that name. Please pick another.', code: 'NAME_TAKEN' });
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Permanently delete the current user's account and everything they made.
// Most rows cascade from the users row (playlists → playlist_tracks,
// playlist_follows, user_follows, bulletin posts/replies, messages — see
// schema.sql and the migrations). Three things don't, and are handled here:
//   1. Tracks they uploaded: seed_tracks.uploader_user_id is ON DELETE SET NULL
//      (migration 006), which used to leave uploads live in the catalog, just
//      unattributed. The privacy policy and the App Store / Google Play
//      deletion rules promise they're removed, so they're deleted explicitly,
//      along with other users' playlist entries that point at them.
//   2. user_play_history and user_search_selections aren't in any tracked
//      schema file (schema drift), so they're cleared explicitly.
//   3. Files on disk: avatar, track audio + covers, playlist covers and post
//      photos are collected inside the transaction and removed after COMMIT.
router.delete('/account', requireAuth, limits.changePassword, async (req, res) => {
  const userId = req.user.id;
  // The current password is required, so a stolen token or an unlocked laptop
  // isn't enough to wipe someone's account and music (SECURITY_RISKS.md SR-37).
  // Same per-account limit as password changes, so it can't be guessed at.
  const { password } = req.body || {};
  if (!password) return res.status(400).json({ error: 'Please enter your password to confirm.' });
  try {
    const { rows: [me] } = await pool.query('SELECT password_hash FROM users WHERE id = $1', [userId]);
    if (!me?.password_hash || !(await bcrypt.compare(password, me.password_hash))) {
      return res.status(400).json({ error: 'That password is incorrect.', code: 'WRONG_PASSWORD' });
    }
  } catch (err) {
    console.error('Delete account check error:', err);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
  // ── A real transaction needs one dedicated client — pool.query() (this file's
  // `pool` is actually config/db.js's { query, pool } wrapper) borrows a fresh
  // connection per call, so BEGIN/COMMIT would land on different connections.
  // Same pattern as playlistController.js's reorderPlaylistTracks. ──
  const client = await pool.pool.connect();
  try {
    await client.query('BEGIN');

    // Every uploaded file this account owns, gathered before the rows go
    const files = await client.query(
      `SELECT profile_picture AS url FROM users WHERE id = $1
       UNION ALL SELECT uploaded_audio_url FROM seed_tracks WHERE uploader_user_id = $1 AND is_user_upload = TRUE
       UNION ALL SELECT uploaded_cover_url FROM seed_tracks WHERE uploader_user_id = $1 AND is_user_upload = TRUE
       UNION ALL SELECT cover_art_url FROM playlists WHERE user_id = $1
       UNION ALL SELECT image_url FROM bulletin_posts WHERE author_id = $1`,
      [userId]
    );
    const fileUrls = files.rows.map((r) => r.url).filter(Boolean);

    // Their tracks leave everyone's playlists, then the catalog
    await client.query(
      `DELETE FROM playlist_tracks WHERE audio_url IN (
         SELECT uploaded_audio_url FROM seed_tracks
         WHERE uploader_user_id = $1 AND is_user_upload = TRUE AND uploaded_audio_url IS NOT NULL)`,
      [userId]
    );
    await client.query('DELETE FROM seed_tracks WHERE uploader_user_id = $1 AND is_user_upload = TRUE', [userId]);

    await client.query('DELETE FROM user_play_history WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM user_search_selections WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM users WHERE id = $1', [userId]);
    await client.query('COMMIT');

    // Files go only once the rows are gone for good. Best-effort: a file
    // already missing on disk shouldn't undo a successful deletion, and
    // scripts/sweepOrphanUploads.js catches anything left behind.
    fileUrls.forEach(deleteUploadedFile);

    // Its sessions went with the account (ON DELETE CASCADE); drop the cookie too
    sessions.clearRefreshCookie(res);
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Delete account error:', err);
    res.status(500).json({ error: 'Failed to delete your account. Please try again.' });
  } finally {
    client.release();
  }
});

// Renew the 15-minute login token with the session cookie (SR-11). The app
// sends the account it thinks it's signed in as, so a tab can tell when another
// tab has signed in to a different account in the same browser (SR-51).
router.post('/session/refresh', sessions.requireAppOrigin, limits.sessionRefresh, async (req, res) => {
  try {
    const expected = typeof req.body?.account === 'string' ? req.body.account : null;
    const r = await sessions.rotateSession(pool, sessions.readRefreshCookie(req), expected);
    if (r.error) {
      if (r.error !== 'ACCOUNT_SWITCHED') sessions.clearRefreshCookie(res);
      if (r.reused) console.warn('Session ended: an old refresh token was used again (possible theft).');
      const code = r.error === 'NO_SESSION' ? 'SESSION_ENDED' : r.error;
      return res.status(401).json({ error: 'Your session has ended. Please sign in again.', code });
    }
    if (r.suspended) return res.status(403).json({ error: SUSPENDED_MESSAGE, code: 'SUSPENDED' });
    if (r.token) sessions.setRefreshCookie(res, r.token);
    res.json({ token: generateToken({ id: r.userId, sessionId: r.sessionId }), userId: r.userId });
  } catch (err) {
    console.error('Session refresh error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// Sign out of this device: its session ends on the server, so neither its
// login token nor its cookie works again, even if copied. Other devices stay
// signed in (SR-11).
router.post('/logout', sessions.requireAppOrigin, requireAuth, async (req, res) => {
  try {
    await sessions.endSession(pool, req.user.sid, 'signed out');
    sessions.clearRefreshCookie(res);
    res.json({ success: true });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// Sign out of every device, this one included
router.post('/logout-everywhere', sessions.requireAppOrigin, requireAuth, async (req, res) => {
  try {
    await sessions.endOtherSessions(pool, req.user.id, null, 'signed out everywhere');
    sessions.clearRefreshCookie(res);
    res.json({ success: true });
  } catch (err) {
    console.error('Logout everywhere error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// Download My Data: a copy of everything Ponytail holds about this account
// (Privacy Policy section 7; services/dataExport.js says what's in and out).
// Sent as a file. Written out directly rather than with res.json, because the
// server-wide rule that keeps birth dates out of responses (index.js) shouldn't
// hide a person's own birth date from their own copy.
router.get('/account/export', requireAuth, limits.dataExport, async (req, res) => {
  try {
    const data = await exportUserData(pool, req.user.id);
    if (!data) return res.status(404).json({ error: 'Account not found.' });
    const day = new Date().toISOString().slice(0, 10);
    res.set('Content-Type', 'application/json; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="ponytail-data-${day}.json"`);
    res.send(JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Data export error:', err);
    res.status(500).json({ error: 'Could not prepare your data. Please try again.' });
  }
});

// Change password — works the same for a listener or an artist account, requires
// the current password to verify identity before setting a new one. A Google-only
// account (made with the old Google sign-in, now removed, so password_hash was
// never set) gets a clear error instead of a confusing bcrypt.compare
// failure against a null hash.
router.put('/change-password', requireAuth, limits.changePassword, async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Please fill out both password fields.' });
  }
  // Same rules as signup, checked here (SR-38)
  const badNew = passwordError(newPassword, 'New password');
  if (badNew) return res.status(400).json({ error: badNew });

  try {
    const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    const user = result.rows[0];

    if (!user?.password_hash) {
      return res.status(400).json({ error: 'This account signed up with Google and has no password to change.' });
    }

    const matches = await bcrypt.compare(currentPassword, user.password_hash);
    if (!matches) {
      // 400, not 401: a 401 tells the app the session itself has ended (SR-48)
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    // Same cost factor as signup (authController.js's register) so an existing
    // password changed here hashes to the same strength as a brand new one.
    const newHash = await bcrypt.hash(newPassword, 12);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, req.user.id]);
    // Every other device is signed out, so whoever had the old password (or a
    // copied login) is out at once (SR-11). This device stays signed in.
    await sessions.endOtherSessions(pool, req.user.id, req.user.sid, 'password changed');

    res.json({ success: true });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Failed to change your password. Please try again.' });
  }
});

// Search seed_tracks by artist or title
router.get('/search', limits.search, async (req, res) => {
  const { q, type, genres } = req.query;
  if (!q || q.trim().length < 2) {
    return res.status(400).json({ error: 'Query must be at least 2 characters.' });
  }
  // Long search text makes fuzzy matching slow for no benefit (SR-29)
  if (q.length > 100) return res.status(400).json({ error: 'Search text is too long (100 characters at most).' });

  // ── Optional genre filter, shared with Discovery's selectedGenres — applied only
  // to the artist/album/track branches below (musician/user results have no genre
  // and are always unaffected by this filter). ──
  const genreList = genres ? genres.split(',').map(g => g.trim()).filter(Boolean) : null;

  try {
    // ── Normalize query — strip punctuation, collapse spaces, lowercase ──
    const normalizedQuery = q.trim().toLowerCase()
      .replace(/['']/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // ── Also strip leading "the " for better matching ──
    const stripped = normalizedQuery.startsWith('the ')
      ? normalizedQuery.slice(4).trim()
      : normalizedQuery;

    const SIMILARITY_THRESHOLD = 0.15;

    let query, params;

    if (type === 'artist') {
      query = `
        SELECT DISTINCT ON (artist) artist, genre
        FROM seed_tracks
        WHERE
          similarity(LOWER(artist), $1) > $3
          OR similarity(LOWER(artist), $2) > $3
          OR LOWER(artist) LIKE '%' || $2 || '%'
        ORDER BY artist, GREATEST(similarity(LOWER(artist), $1), similarity(LOWER(artist), $2)) DESC
        LIMIT 10
      `;
      params = [normalizedQuery, stripped, SIMILARITY_THRESHOLD];
    } else if (type === 'track') {
      query = `
        SELECT title, artist, album, genre
        FROM seed_tracks
        WHERE
          similarity(LOWER(title), $1) > $3
          OR similarity(LOWER(title), $2) > $3
          OR LOWER(title) LIKE '%' || $2 || '%'
        ORDER BY GREATEST(similarity(LOWER(title), $1), similarity(LOWER(title), $2)) DESC
        LIMIT 10
      `;
      params = [normalizedQuery, stripped, SIMILARITY_THRESHOLD];
   } else {
  query = `
    (
      SELECT DISTINCT ON (artist)
        'artist' as type,
        artist as name,
        genre,
        NULL as album,
        NULL as artist_name,
        cover,
        NULL as filename,
        is_user_upload,
        uploaded_audio_url,
        uploaded_cover_url,
        NULL::uuid as user_id,
        NULL as username,
        NULL as profile_picture,
        GREATEST(
          similarity(LOWER(artist), $1),
          similarity(LOWER(artist), $2)
        ) as score
      FROM seed_tracks
      WHERE
        (
          similarity(LOWER(artist), $1) > $3
          OR similarity(LOWER(artist), $2) > $3
          OR LOWER(artist) LIKE '%' || $2 || '%'
        )
        AND ($4::text[] IS NULL OR genre = ANY($4))
      ORDER BY artist, score DESC
      LIMIT 5
    )
    UNION ALL
    (
      SELECT DISTINCT ON (artist, album)
        'album' as type,
        album as name,
        genre,
        album,
        artist as artist_name,
        cover,
        NULL as filename,
        is_user_upload,
        uploaded_audio_url,
        uploaded_cover_url,
        NULL::uuid as user_id,
        NULL as username,
        NULL as profile_picture,
        GREATEST(
          similarity(LOWER(album), $1),
          similarity(LOWER(album), $2)
        ) as score
      FROM seed_tracks
      WHERE
        album IS NOT NULL AND album != ''
        AND (
          similarity(LOWER(album), $1) > $3
          OR similarity(LOWER(album), $2) > $3
          OR LOWER(album) LIKE '%' || $2 || '%'
        )
        AND ($4::text[] IS NULL OR genre = ANY($4))
      ORDER BY artist, album, score DESC
      LIMIT 5
    )
    UNION ALL
    (
      SELECT
        'track' as type,
        title as name,
        genre,
        album,
        artist as artist_name,
        cover,
        filename,
        is_user_upload,
        uploaded_audio_url,
        uploaded_cover_url,
        NULL::uuid as user_id,
        NULL as username,
        NULL as profile_picture,
        GREATEST(
          similarity(LOWER(title), $1),
          similarity(LOWER(title), $2)
        ) as score
      FROM seed_tracks
      WHERE
        (
          similarity(LOWER(title), $1) > $3
          OR similarity(LOWER(title), $2) > $3
          OR LOWER(title) LIKE '%' || $2 || '%'
        )
        AND ($4::text[] IS NULL OR genre = ANY($4))
      ORDER BY score DESC
      LIMIT 5
    )
    UNION ALL
    (
      SELECT
        'musician' as type,
        COALESCE(display_name, username) as name,
        NULL as genre,
        NULL as album,
        NULL as artist_name,
        NULL as cover,
        NULL as filename,
        NULL::boolean as is_user_upload,
        NULL as uploaded_audio_url,
        NULL as uploaded_cover_url,
        id as user_id,
        username,
        profile_picture,
        GREATEST(
          similarity(LOWER(username), $1),
          similarity(LOWER(COALESCE(display_name, '')), $1)
        ) as score
      FROM users
      WHERE
        is_artist = true
        AND (
          similarity(LOWER(username), $1) > $3
          OR similarity(LOWER(COALESCE(display_name, '')), $1) > $3
          OR LOWER(username) LIKE '%' || $2 || '%'
          OR LOWER(COALESCE(display_name, '')) LIKE '%' || $2 || '%'
        )
      ORDER BY score DESC
      LIMIT 5
    )
    UNION ALL
    (
      SELECT
        'user' as type,
        COALESCE(display_name, username) as name,
        NULL as genre,
        NULL as album,
        NULL as artist_name,
        NULL as cover,
        NULL as filename,
        NULL::boolean as is_user_upload,
        NULL as uploaded_audio_url,
        NULL as uploaded_cover_url,
        id as user_id,
        username,
        profile_picture,
        GREATEST(
          similarity(LOWER(username), $1),
          similarity(LOWER(COALESCE(display_name, '')), $1)
        ) as score
      FROM users
      WHERE
        is_artist = false
        AND (
          similarity(LOWER(username), $1) > $3
          OR similarity(LOWER(COALESCE(display_name, '')), $1) > $3
          OR LOWER(username) LIKE '%' || $2 || '%'
          OR LOWER(COALESCE(display_name, '')) LIKE '%' || $2 || '%'
        )
      ORDER BY score DESC
      LIMIT 5
    )
    ORDER BY score DESC
    LIMIT 15
  `;
  params = [normalizedQuery, stripped, SIMILARITY_THRESHOLD, genreList];
    }

    const result = await pool.query(query, params);

    // Verified badges for musician results (one extra lookup, not per row)
    const musicianIds = result.rows.filter(r => r.type === 'musician' && r.user_id).map(r => r.user_id);
    const verifiedIds = new Set();
    if (musicianIds.length) {
      const v = await pool.query(
        'SELECT id FROM users WHERE id = ANY($1::uuid[]) AND artist_verified = TRUE', [musicianIds]
      );
      v.rows.forEach(row => verifiedIds.add(row.id));
    }

    const mapped = result.rows.map(r => {
      if (r.type === 'musician' || r.type === 'user') {
        return {
          ...r,
          artist_verified: verifiedIds.has(r.user_id),
          coverUrl: r.profile_picture || null,
          audioUrl: null,
        };
      }
      return {
        ...r,
        coverUrl: getCoverUrl({ ...r, artist: r.artist_name }),
        audioUrl: getAudioUrl({ ...r, artist: r.artist_name }),
      };
    });
    res.json({ results: mapped });
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Search failed' });
  }
});

// Get another user's public profile — username, display name, avatar, taste, and
// only their PUBLIC playlists (private ones stay private to everyone but the owner).
router.get('/users/:username', requireAuth, async (req, res) => {
  const { username } = req.params;

  try {
    const userResult = await pool.query(
      `SELECT id, username, display_name, profile_picture, favorite_artists, is_artist, artist_verified,
              (SELECT COUNT(*)::int FROM user_follows WHERE followed_id = users.id) AS followers_count,
              (SELECT COUNT(*)::int FROM user_follows WHERE follower_id = users.id) AS following_count,
              EXISTS(
                SELECT 1 FROM user_follows
                WHERE follower_id = $2 AND followed_id = users.id
              ) AS is_following,
              EXISTS(
                SELECT 1 FROM user_blocks
                WHERE blocker_id = $2 AND blocked_id = users.id
              ) AS is_blocked
       FROM users WHERE lower(username) = lower($1)`,
      [username, req.user.id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const profile = userResult.rows[0];

    const playlistsResult = await pool.query(
      `SELECT p.id, p.title, p.description, p.cover_art_url, p.is_public,
              p.created_at, p.updated_at,
              COUNT(pt.id)::int AS track_count
       FROM playlists p
       LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
       WHERE p.user_id = $1 AND p.is_public = true
       GROUP BY p.id
       ORDER BY p.updated_at DESC`,
      [profile.id]
    );

    res.json({
      user: {
        username: profile.username,
        display_name: profile.display_name,
        profile_picture: profile.profile_picture,
        favorite_artists: profile.favorite_artists,
        is_artist: profile.is_artist,
        artist_verified: !!profile.artist_verified,
        followers_count: profile.followers_count,
        following_count: profile.following_count,
        is_following: profile.is_following,
        is_blocked: profile.is_blocked,
      },
      playlists: playlistsResult.rows,
    });
  } catch (err) {
    console.error('Get public profile error:', err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// Musicians and other users the current user follows — powers the "Musicians You
// Follow" / "People You Follow" rows in ProfilePanel, split the same way search
// results are (is_artist true vs false). Placed ahead of /users/:username in this
// file only for readability; route shape (/users/me/following, two segments) never
// collides with /users/:username (one segment) regardless of order.
router.get('/users/me/following', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.username, u.display_name, u.profile_picture, u.is_artist, u.genre
       FROM user_follows uf
       JOIN users u ON u.id = uf.followed_id
       WHERE uf.follower_id = $1
       ORDER BY uf.created_at DESC`,
      [req.user.id]
    );

    const musicians = [];
    const people = [];
    for (const row of result.rows) {
      const entry = {
        username: row.username,
        name: row.display_name || row.username,
        profilePicture: row.profile_picture,
        genre: row.genre,
      };
      if (row.is_artist) musicians.push(entry);
      else people.push(entry);
    }

    res.json({ musicians, people });
  } catch (err) {
    console.error('Get following error:', err);
    res.status(500).json({ error: 'Failed to fetch following list.' });
  }
});

// Follow another user
router.post('/users/:username/follow', requireAuth, async (req, res) => {
  const { username } = req.params;

  try {
    const targetResult = await pool.query('SELECT id FROM users WHERE lower(username) = lower($1)', [username]);
    if (targetResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const targetId = targetResult.rows[0].id;

    if (targetId === req.user.id) {
      return res.status(400).json({ error: "You can't follow yourself." });
    }

    await pool.query(
      `INSERT INTO user_follows (follower_id, followed_id) VALUES ($1, $2)
       ON CONFLICT (follower_id, followed_id) DO NOTHING`,
      [req.user.id, targetId]
    );

    res.json({ success: true });
  } catch (err) {
    console.error('Follow user error:', err);
    res.status(500).json({ error: 'Failed to follow user' });
  }
});

// Unfollow another user
router.delete('/users/:username/follow', requireAuth, async (req, res) => {
  const { username } = req.params;

  try {
    const targetResult = await pool.query('SELECT id FROM users WHERE lower(username) = lower($1)', [username]);
    if (targetResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const targetId = targetResult.rows[0].id;

    await pool.query(
      'DELETE FROM user_follows WHERE follower_id = $1 AND followed_id = $2',
      [req.user.id, targetId]
    );

    res.json({ success: true });
  } catch (err) {
    console.error('Unfollow user error:', err);
    res.status(500).json({ error: 'Failed to unfollow user' });
  }
});

// Get random tracks for discovery
router.get('/tracks/random', limits.catalog, async (req, res) => {
  const { limit = 10 } = req.query;
  try {
    const result = await pool.query(
      `SELECT title, artist, album, genre, cover, filename
       FROM seed_tracks
       ORDER BY RANDOM()
       LIMIT $1`,
      [clampLimit(limit)]
    );
    const tracks = result.rows.map(buildTrackUrls);
    res.json({ tracks });
  } catch (err) {
    console.error('Random tracks error:', err);
    res.status(500).json({ error: 'Failed to fetch tracks' });
  }
});

// Get albums for the Discovery feed — genre-filtered if genres provided, otherwise personalized via history
router.get('/albums/discover', requireAuth, async (req, res) => {
  const { genres, limit = 15 } = req.query;

  try {
    let result;

    // ── Place filter (Discovery's Place tab): `places` is a JSON array of
    // tokens ("p:<placeId>" or "a:<artist>"), `near` a radius in miles from
    // the listener's home city. All of them are OR'd together, then AND'd
    // with the genre filter. See services/geo.js. ──
    const placeTokens = geo.parsePlaceTokens(req.query.places);
    const nearRadius = geo.parseNearRadius(req.query.near);
    const placeFilterRequested = placeTokens.length > 0 || !!nearRadius;
    const placeSpecs = placeFilterRequested
      ? await geo.resolvePlaceSpecs({ tokens: placeTokens, nearRadius, userId: req.user.id })
      : [];

    if (genres || placeFilterRequested) {
      // ── Filter mode — up to 5 genres OR'd together, AND any picked places ──
      const genreList = geo.parseGenres(genres);
      const params = [];
      const conds = [];
      if (genreList.length) {
        params.push(genreList);
        conds.push(`genre = ANY($${params.length})`);
      }
      // A place filter that resolved to nothing (e.g. "near me" with no home
      // city saved) must return nothing, not silently fall back to everywhere.
      conds.push(placeFilterRequested ? (geo.specsSql(placeSpecs, params) || 'FALSE') : 'TRUE');
      params.push(clampLimit(limit) * 3);

      result = await pool.query(
        `SELECT DISTINCT ON (artist, album)
          artist, album, genre, cover, filename, is_user_upload, uploaded_audio_url, uploaded_cover_url
        FROM (
          SELECT * FROM seed_tracks
          WHERE album IS NOT NULL AND album != ''
            AND ${conds.join(' AND ')}
          ORDER BY RANDOM()
          LIMIT 1000
        ) randomized
        LIMIT $${params.length}`,
        params
      );
    } else {
      // ── No genre filter — personalize using onboarding favorite artists (weighted heavily) + play history ──
      const userResult = await pool.query(
        `SELECT favorite_artists FROM users WHERE id = $1`,
        [req.user.id]
      );
      // favorite_artists is stored as an array of {name, coverUrl, ...} objects from the
      // MusicBrainz autocomplete picked during onboarding, not plain strings — normalize
      // to names before using it to match seed_tracks.artist.
      const favoriteArtists = (userResult.rows[0]?.favorite_artists || [])
        .map(a => (typeof a === 'string' ? a : a?.name))
        .filter(Boolean);

      const historyResult = await pool.query(
        `SELECT DISTINCT artist, genre FROM user_play_history WHERE user_id = $1`,
        [req.user.id]
      );
      const historyArtists = historyResult.rows.map(r => r.artist);
      const historyGenres = [...new Set(historyResult.rows.map(r => r.genre).filter(Boolean))];

      if (favoriteArtists.length === 0 && historyArtists.length === 0) {
        // ── Brand new user, no signal at all yet — fall back to fully random ──
        result = await pool.query(
          `SELECT DISTINCT ON (artist, album)
            artist, album, genre, cover, filename, is_user_upload, uploaded_audio_url, uploaded_cover_url
          FROM (
            SELECT * FROM seed_tracks
            WHERE album IS NOT NULL AND album != ''
            ORDER BY RANDOM()
            LIMIT 1000
          ) randomized
          LIMIT $1`,
          [clampLimit(limit) * 3]
        );
      } else {
        // ── Weighted query: favorite artists OR history artists OR history genres, favorites get priority via UNION ordering ──
        result = await pool.query(
          `SELECT * FROM (
            (
              SELECT DISTINCT ON (artist, album)
                artist, album, genre, cover, filename, is_user_upload, uploaded_audio_url, uploaded_cover_url, 2 as weight
              FROM (
                SELECT * FROM seed_tracks
                WHERE album IS NOT NULL AND album != ''
                  AND artist = ANY($1)
                ORDER BY RANDOM()
                LIMIT 500
              ) randomized_favorites
              LIMIT $3
            )
            UNION ALL
            (
              SELECT DISTINCT ON (artist, album)
                artist, album, genre, cover, filename, is_user_upload, uploaded_audio_url, uploaded_cover_url, 1 as weight
              FROM (
                SELECT * FROM seed_tracks
                WHERE album IS NOT NULL AND album != ''
                  AND (artist = ANY($2) OR genre = ANY($4))
                  AND NOT (artist = ANY($1))
                ORDER BY RANDOM()
                LIMIT 500
              ) randomized_history
              LIMIT $3
            )
          ) AS combined
          ORDER BY weight DESC, RANDOM()
          LIMIT $5`,
          [favoriteArtists, historyArtists, clampLimit(limit) * 2, historyGenres, clampLimit(limit) * 3]
        );
      }
    }

    // ── Shuffle and trim to requested limit, resolve real cover/audio URLs ──
    const shuffled = result.rows.sort(() => Math.random() - 0.5).slice(0, clampLimit(limit));

    const albums = shuffled.map(row => ({
      artist: row.artist,
      album: row.album,
      genre: row.genre,
      coverUrl: getCoverUrl(row),
      audioUrl: getAudioUrl(row),
    }));

    res.json({ albums });
  } catch (err) {
    console.error('Discover albums error:', err);
    res.status(500).json({ error: 'Failed to fetch discovery albums' });
  }
});

// Get full artist detail — albums grouped, plus tags
router.get('/artists/detail', limits.catalog, async (req, res) => {
  const { name } = req.query;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Artist name is required.' });
  }

  try {
    const result = await pool.query(
      `SELECT title, album, genre, subgenre, similar_artist, mood, cover, filename,
              is_user_upload, uploaded_audio_url, uploaded_cover_url
       FROM seed_tracks
       WHERE artist = $1
       ORDER BY album`,
      [name]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found.' });
    }

    // ── Group tracks by album ──
    const albumMap = new Map();
    for (const row of result.rows) {
      if (!row.album) continue;
      if (!albumMap.has(row.album)) {
        albumMap.set(row.album, {
          album: row.album,
          trackCount: 0,
          cover: row.cover,
          filename: row.filename,
          is_user_upload: row.is_user_upload,
          uploaded_audio_url: row.uploaded_audio_url,
          uploaded_cover_url: row.uploaded_cover_url,
        });
      }
      albumMap.get(row.album).trackCount += 1;
    }

    const albums = Array.from(albumMap.values()).map(a => ({
      album: a.album,
      trackCount: a.trackCount,
      coverUrl: getCoverUrl(a),
      audioUrl: getAudioUrl({ ...a, artist: name }),
    }));

    // ── Collect unique tags across all tracks ──
    const genres = [...new Set(result.rows.map(r => r.genre).filter(Boolean))];
    const subgenres = [...new Set(result.rows.map(r => r.subgenre).filter(Boolean))];
    const similarArtists = [...new Set(result.rows.map(r => r.similar_artist).filter(Boolean))];
    const moods = [...new Set(result.rows.map(r => r.mood).filter(Boolean))];

    // ── Background image: cover of the album with the most tracks ──
    const backgroundAlbum = albums.sort((a, b) => b.trackCount - a.trackCount)[0];

    // The verified Ponytail account for this catalog artist, if one exists
    const verified = await verifiedAccountForArtist(name);

    res.json({
      artist: name,
      verified: !!verified,
      verifiedUsername: verified?.username || null,
      backgroundUrl: backgroundAlbum?.coverUrl || null,
      albums,
      genres,
      subgenres,
      similarArtists,
      moods,
    });
  } catch (err) {
    console.error('Artist detail error:', err);
    res.status(500).json({ error: 'Failed to fetch artist detail' });
  }
});

// Get full album detail — tracklist in order
router.get('/albums/detail', limits.catalog, async (req, res) => {
  const { artist, album } = req.query;
  if (!artist || !album) {
    return res.status(400).json({ error: 'Artist and album are required.' });
  }

  try {
    const result = await pool.query(
      `SELECT title, track_number, length_seconds, genre, cover, filename,
              is_user_upload, uploaded_audio_url, uploaded_cover_url
      FROM seed_tracks
      WHERE artist = $1 AND album = $2
      ORDER BY
        CASE WHEN track_number ~ '^[0-9]+$' THEN track_number::int ELSE 999 END`,
      [artist, album]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Album not found.' });
    }

    // ── Per-track resolution, not one shared album-level cover — a musician's own
    // upload carries its own uploaded_cover_url distinct from any catalog cover, and
    // even within the catalog this is more correct than assuming every track on an
    // album shares exactly the first row's cover. ──
    const tracks = result.rows.map((row, i) => ({
      trackNumber: row.track_number || String(i + 1),
      title: row.title,
      lengthSeconds: row.length_seconds,
      coverUrl: getCoverUrl(row),
      audioUrl: getAudioUrl({ ...row, artist, album }),
    }));

    res.json({
      artist,
      album,
      coverUrl: getCoverUrl(result.rows[0]),
      genre: result.rows[0].genre,
      tracks,
    });
  } catch (err) {
    console.error('Album detail error:', err);
    res.status(500).json({ error: 'Failed to fetch album detail' });
  }
});

// Get random albums for discovery (one random track per album for preview audio)
router.get('/albums/random', limits.catalog, async (req, res) => {
  const { limit = 15 } = req.query;
  try {
    const result = await pool.query(
      `SELECT DISTINCT ON (artist, album)
        artist, album, genre, cover, filename, is_user_upload, uploaded_audio_url, uploaded_cover_url
       FROM seed_tracks
       WHERE album IS NOT NULL AND album != ''
       ORDER BY artist, album, RANDOM()
       LIMIT $1`,
      [clampLimit(limit) * 3] // overfetch since we'll shuffle and trim after grouping
    );

    // ── Shuffle the album list and trim to requested limit ──
    const shuffled = result.rows.sort(() => Math.random() - 0.5).slice(0, clampLimit(limit));

    const albums = shuffled.map(row => ({
      artist: row.artist,
      album: row.album,
      genre: row.genre,
      coverUrl: getCoverUrl(row),
      audioUrl: getAudioUrl(row),
    }));

    res.json({ albums });
  } catch (err) {
    console.error('Random albums error:', err);
    res.status(500).json({ error: 'Failed to fetch albums' });
  }
});

// Get tracks similar to a given track, based on genre and similar_artist
router.get('/tracks/similar', limits.catalog, async (req, res) => {
  const { artist, genre, limit = 8 } = req.query;

  try {
    let similarArtists = [];
    if (artist) {
      const tagResult = await pool.query(
        `SELECT DISTINCT similar_artist FROM seed_tracks WHERE artist = $1 AND similar_artist IS NOT NULL`,
        [artist]
      );
      similarArtists = tagResult.rows.map(r => r.similar_artist).filter(Boolean);
    }

    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (similarArtists.length > 0) {
      conditions.push(`artist = ANY($${paramIndex})`);
      params.push(similarArtists);
      paramIndex++;
    }

    if (genre) {
      conditions.push(`genre = $${paramIndex}`);
      params.push(genre);
      paramIndex++;
    }

    if (artist) {
      conditions.push(`artist != $${paramIndex}`);
      params.push(artist);
      paramIndex++;
    }

    if (conditions.length === 0) {
      return res.json({ tracks: [] });
    }

    const whereClause = conditions.length > 1
      ? `(${conditions.slice(0, -1).filter((_, i) => i < conditions.length - (artist ? 1 : 0)).join(' OR ')})${artist ? ` AND ${conditions[conditions.length - 1]}` : ''}`
      : conditions[0];

    params.push(clampLimit(limit));
    const limitParam = paramIndex;

    const result = await pool.query(
      `SELECT title, artist, album, genre, cover, filename
       FROM seed_tracks
       WHERE ${whereClause}
       ORDER BY RANDOM()
       LIMIT $${limitParam}`,
      params
    );

    const tracks = result.rows.map(buildTrackUrls);
    res.json({ tracks });
  } catch (err) {
    console.error('Similar tracks error:', err);
    res.status(500).json({ error: 'Failed to fetch similar tracks' });
  }
});

// Search unique artists from seed_tracks
router.get('/artists/search', limits.search, async (req, res) => {
  const { q } = req.query;
  if (!q || q.trim().length < 2 || q.length > 100) {
    return res.status(400).json({ artists: [] });
  }
  try {
    const result = await pool.query(
      `SELECT DISTINCT ON (artist)
        artist as name,
        genre,
        cover,
        is_user_upload,
        uploaded_cover_url
       FROM seed_tracks
       WHERE LOWER(artist) LIKE $1
       ORDER BY artist
       LIMIT 8`,
      [`%${q.trim().toLowerCase()}%`]
    );
    const artists = result.rows.map(r => ({
      id: r.name,
      name: r.name,
      genre: r.genre,
      coverUrl: getCoverUrl(r),
    }));
    res.json({ artists });
  } catch (err) {
    console.error('Artist search error:', err);
    res.status(500).json({ error: 'Search failed', artists: [] });
  }
});

// New releases — most recently seeded tracks
router.get('/tracks/new-releases', limits.catalog, async (req, res) => {
  const { limit = 10 } = req.query;
  try {
    const result = await pool.query(
      `SELECT title, artist, album, genre, cover, filename
       FROM seed_tracks
       ORDER BY created_at DESC
       LIMIT $1`,
      [clampLimit(limit)]
    );
    const tracks = result.rows.map(buildTrackUrls);
    res.json({ tracks });
  } catch (err) {
    console.error('New releases error:', err);
    res.status(500).json({ error: 'Failed to fetch new releases' });
  }
});

// Suggested tracks by genre
router.get('/tracks/suggested', limits.catalog, async (req, res) => {
  const { genres, limit = 10 } = req.query;
  try {
    let result;
    if (genres) {
      const genreList = genres.split(',').map(g => g.trim());
      result = await pool.query(
        `SELECT title, artist, album, genre, cover, filename
         FROM seed_tracks
         WHERE genre = ANY($1)
         ORDER BY RANDOM()
         LIMIT $2`,
        [genreList, clampLimit(limit)]
      );
    } else {
      result = await pool.query(
        `SELECT title, artist, album, genre, cover, filename
         FROM seed_tracks
         ORDER BY RANDOM()
         LIMIT $1`,
        [clampLimit(limit)]
      );
    }
    const tracks = result.rows.map(buildTrackUrls);
    res.json({ tracks });
  } catch (err) {
    console.error('Suggested tracks error:', err);
    res.status(500).json({ error: 'Failed to fetch suggested tracks' });
  }
});

// Record a track play in the user's permanent listening history (upsert, no duplicates)
router.post('/history/play', requireAuth, async (req, res) => {
  const { title, artist, album, genre } = req.body;
  if (!title || !artist) {
    return res.status(400).json({ error: 'Title and artist are required.' });
  }

  try {
    await pool.query(
      `INSERT INTO user_play_history (user_id, track_title, artist, album, genre)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, track_title, artist)
       DO UPDATE SET
         last_played_at = NOW(),
         play_count = user_play_history.play_count + 1`,
      [req.user.id, title, artist, album || null, genre || null]
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Play history error:', err);
    res.status(500).json({ error: 'Failed to record play history' });
  }
});

// Record a track selected specifically from search results (upsert, no duplicates)
router.post('/history/search-selection', requireAuth, async (req, res) => {
  const { title, artist, album, genre } = req.body;
  if (!title || !artist) {
    return res.status(400).json({ error: 'Title and artist are required.' });
  }

  try {
    await pool.query(
      `INSERT INTO user_search_selections (user_id, track_title, artist, album, genre)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, track_title, artist) DO NOTHING`,
      [req.user.id, title, artist, album || null, genre || null]
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Search selection history error:', err);
    res.status(500).json({ error: 'Failed to record search selection' });
  }
});

// Record a thumbs up/down rating on a track ─ personalized signal (distinct from
// seed_tracks.thumb_up/thumb_down's global counters). Upserts into the same
// user_play_history row play history already uses, so rating a track straight
// from a Radio station (before it's technically "played") still works.
router.post('/history/rate', requireAuth, async (req, res) => {
  const { title, artist, album, genre, rating } = req.body;
  if (!title || !artist) {
    return res.status(400).json({ error: 'Title and artist are required.' });
  }
  if (rating !== 1 && rating !== -1 && rating !== 0) {
    return res.status(400).json({ error: 'rating must be 1, -1, or 0 to clear.' });
  }

  try {
    // 0 takes the thumb back; the play history row itself stays
    if (rating === 0) {
      await pool.query(
        `UPDATE user_play_history SET rating = NULL
         WHERE user_id = $1 AND track_title = $2 AND artist = $3`,
        [req.user.id, title, artist]
      );
      return res.json({ success: true, rating: null });
    }

    await pool.query(
      `INSERT INTO user_play_history (user_id, track_title, artist, album, genre, rating)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id, track_title, artist)
       DO UPDATE SET rating = $6`,
      [req.user.id, title, artist, album || null, genre || null, rating]
    );
    res.json({ success: true, rating });
  } catch (err) {
    console.error('Rate track error:', err);
    res.status(500).json({ error: 'Failed to rate track.' });
  }
});

// Every track this user has thumbed up or down, so the Radio tuner can show
// the thumbs already lit when one of those tracks comes round again.
router.get('/history/ratings', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT track_title AS title, artist, rating
       FROM user_play_history
       WHERE user_id = $1 AND rating IS NOT NULL`,
      [req.user.id]
    );
    res.json({ ratings: result.rows });
  } catch (err) {
    console.error('Get ratings error:', err);
    res.status(500).json({ error: 'Failed to load ratings.' });
  }
});

// Get the user's most recent activity — merged play history and search selections, deduplicated by track
router.get('/history/recent', requireAuth, async (req, res) => {
  const { limit = 10 } = req.query;

  try {
    const result = await pool.query(
      `SELECT track_title, artist, album, genre, activity_at FROM (
        SELECT track_title, artist, album, genre, last_played_at as activity_at
        FROM user_play_history
        WHERE user_id = $1
        UNION ALL
        SELECT track_title, artist, album, genre, selected_at as activity_at
        FROM user_search_selections
        WHERE user_id = $1
      ) combined_activity
      ORDER BY activity_at DESC`,
      [req.user.id]
    );

    // ── Deduplicate by track identity, keeping the first (most recent) occurrence ──
    const seen = new Set();
    const deduped = [];
    for (const row of result.rows) {
      const key = `${row.track_title}|${row.artist}`;
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(row);
      }
    }

    const trimmed = deduped.slice(0, clampLimit(limit));

    // ── Look up real cover/filename for each track from seed_tracks, then resolve real URLs ──
    const tracks = await Promise.all(trimmed.map(async (row) => {
      const seedResult = await pool.query(
        `SELECT cover, filename, is_user_upload, uploaded_audio_url, uploaded_cover_url
         FROM seed_tracks WHERE title = $1 AND artist = $2 LIMIT 1`,
        [row.track_title, row.artist]
      );
      const seedRow = seedResult.rows[0];

      return {
        title: row.track_title,
        artist: row.artist,
        album: row.album,
        genre: row.genre,
        coverUrl: seedRow ? getCoverUrl(seedRow) : null,
        audioUrl: seedRow ? getAudioUrl({ ...seedRow, artist: row.artist, album: row.album }) : `http://localhost:5000/audio/dummy.mp3`,
      };
    }));

    res.json({ tracks });
  } catch (err) {
    console.error('Recent activity error:', err);
    res.status(500).json({ error: 'Failed to fetch recent activity' });
  }
});

// Get personalized home feed tracks — seeded from user's full play history, merged and shuffled
router.get('/home/feed', requireAuth, async (req, res) => {
  const { limit = 20 } = req.query;

  try {
    // ── Get all tracks from user's play history as seeds ──
    const historyResult = await pool.query(
      `SELECT track_title, artist, genre FROM user_play_history
       WHERE user_id = $1
       ORDER BY last_played_at DESC`,
      [req.user.id]
    );

    const historyTracks = historyResult.rows;

    // ── If no history yet, fall back to favorite artists or pure random ──
    if (historyTracks.length === 0) {
      const userResult = await pool.query(
        `SELECT favorite_artists FROM users WHERE id = $1`,
        [req.user.id]
      );
      // Same normalization as the discovery-feed query above — favorite_artists holds
      // {name, coverUrl, ...} objects, not plain strings.
      const favoriteArtists = (userResult.rows[0]?.favorite_artists || [])
        .map(a => (typeof a === 'string' ? a : a?.name))
        .filter(Boolean);

      let fallbackResult;
      if (favoriteArtists.length > 0) {
        fallbackResult = await pool.query(
          `SELECT title, artist, album, genre, cover, filename, length_seconds,
                  is_user_upload, uploaded_audio_url, uploaded_cover_url
           FROM seed_tracks
           WHERE artist = ANY($1)
           ORDER BY RANDOM()
           LIMIT $2`,
          [favoriteArtists, clampLimit(limit)]
        );
      } else {
        fallbackResult = await pool.query(
          `SELECT title, artist, album, genre, cover, filename, length_seconds,
                  is_user_upload, uploaded_audio_url, uploaded_cover_url
           FROM seed_tracks
           ORDER BY RANDOM()
           LIMIT $1`,
          [clampLimit(limit)]
        );
      }

      const tracks = fallbackResult.rows.map(buildTrackUrls).map(t => ({
        title: t.title,
        artist: t.artist,
        album: t.album,
        genre: t.genre,
        length_seconds: t.length_seconds,
        coverUrl: t.coverUrl,
        audioUrl: t.audioUrl,
        similarTo: null,
      }));
      return res.json({ tracks });
    }

    // ── For each history track, fetch a small batch of similar tracks ──
    const tracksPerSeed = Math.max(2, Math.ceil(clampLimit(limit) / historyTracks.length));
    const seen = new Set();
    const allTracks = [];

    for (const seed of historyTracks) {
      const similar = await pool.query(
        `SELECT title, artist, album, genre, cover, filename, length_seconds,
                is_user_upload, uploaded_audio_url, uploaded_cover_url
         FROM seed_tracks
         WHERE (
           artist IN (
             SELECT DISTINCT similar_artist FROM seed_tracks
             WHERE artist = $1 AND similar_artist IS NOT NULL
           )
           OR genre = $2
         )
         AND artist != $1
         ORDER BY RANDOM()
         LIMIT $3`,
        [seed.artist, seed.genre, tracksPerSeed]
      );

      for (const row of similar.rows) {
        const key = `${row.title}|${row.artist}`;
        if (!seen.has(key)) {
          seen.add(key);
          const resolved = buildTrackUrls(row);
          allTracks.push({
            title: row.title,
            artist: row.artist,
            album: row.album,
            genre: row.genre,
            length_seconds: row.length_seconds,
            coverUrl: resolved.coverUrl,
            audioUrl: resolved.audioUrl,
            similarTo: seed.artist, 
          });
        }
      }
    }

    // ── Shuffle the merged pool and trim to requested limit ──
    const shuffled = allTracks.sort(() => Math.random() - 0.5).slice(0, clampLimit(limit));
    res.json({ tracks: shuffled });

  } catch (err) {
    console.error('Home feed error:', err);
    res.status(500).json({ error: 'Failed to fetch home feed' });
  }
});

// Increment thumb_up count on a track — global like counter
router.post('/tracks/like', requireAuth, async (req, res) => {
  const { title, artist } = req.body;
  if (!title || !artist) {
    return res.status(400).json({ error: 'Title and artist are required.' });
  }

  try {
    const result = await pool.query(
      `UPDATE seed_tracks
       SET thumb_up = COALESCE(thumb_up, 0) + 1
       WHERE title = $1 AND artist = $2
       RETURNING thumb_up`,
      [title, artist]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Track not found.' });
    }

    res.json({ success: true, thumbUp: result.rows[0].thumb_up });
  } catch (err) {
    console.error('Track like error:', err);
    res.status(500).json({ error: 'Failed to like track' });
  }
});

// Increment thumb_down count on a track — global dislike counter
router.post('/tracks/dislike', requireAuth, async (req, res) => {
  const { title, artist } = req.body;
  if (!title || !artist) {
    return res.status(400).json({ error: 'Title and artist are required.' });
  }

  try {
    const result = await pool.query(
      `UPDATE seed_tracks
       SET thumb_down = COALESCE(thumb_down, 0) + 1
       WHERE title = $1 AND artist = $2
       RETURNING thumb_down`,
      [title, artist]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Track not found.' });
    }

    res.json({ success: true, thumbDown: result.rows[0].thumb_down });
  } catch (err) {
    console.error('Track dislike error:', err);
    res.status(500).json({ error: 'Failed to dislike track' });
  }
});

module.exports = router;