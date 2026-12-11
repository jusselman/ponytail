import { useState, useEffect } from "react";
import { getMe, getToken, rateTrack, getTrackRatings } from '../services/authService';
import AppHeader from '../components/AppHeader';
import MiniPlayer from '../components/MiniPlayer';
import FooterNav from '../components/FooterNav';
import FullPlayer from '../components/FullPlayer';
import ProfilePanel from '../components/ProfilePanel';
import PublicPlaylistPanel from '../components/PublicPlaylistPanel';
import MessagesLayer from '../components/MessagesLayer';
import ReportSheet from '../components/ReportSheet';
import TipPanel, { TipHeartIcon } from '../components/TipPanel';
import { useUI } from '../context/UIContext';
import { usePlayer } from '../context/PlayerContext';

// ─── Colors ───────────────────────────────────────────────────────────────────
const colors = {
  bg: "#222222",
  bgDeep: "#222222",
  bgCard: "#2a2a2a",
  bgCardHover: "#303030",
  teal: "#5DEBD7",
  tealDark: "#3ecfba",
  tealGlow: "rgba(93,235,215,0.15)",
  text: "#ffffff",
  textSecondary: "#aaaaaa",
  muted: "#999999",
  border: "rgba(255,255,255,0.07)",
};

// ─── Format seconds as m:ss ───────────────────────────────────────────────────
const formatDuration = (seconds) => {
  if (!seconds) return "--:--";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

// ─── Waveform Animation ───────────────────────────────────────────────────────
const WaveformIcon = ({ playing }) => (
  <div style={{ display: "flex", alignItems: "center", gap: "2px", height: "16px" }}>
    {[1, 2, 3, 4, 5].map((i) => (
      <div
        key={i}
        style={{
          width: "2px",
          borderRadius: "2px",
          backgroundColor: colors.teal,
          animation: playing ? `wave ${0.4 + i * 0.1}s ease-in-out infinite alternate` : "none",
          height: playing ? "100%" : "4px",
          transition: "height 0.2s ease",
        }}
      />
    ))}
  </div>
);

// ─── Avatar ───────────────────────────────────────────────────────────────────
const Avatar = ({ name, size = 42, coverUrl }) => {
  const initials = name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
  const hue = name.charCodeAt(0) * 37 % 360;

  if (coverUrl) {
    return (
      <div style={{ width: size, height: size, borderRadius: "50%", overflow: "hidden", flexShrink: 0 }}>
        <img src={coverUrl} alt={name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </div>
    );
  }

  return (
    <div style={{
      width: size, height: size, borderRadius: "50%",
      background: `linear-gradient(135deg, hsl(${hue}, 60%, 45%), hsl(${hue + 40}, 70%, 35%))`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: size * 0.35, fontWeight: "700", color: "#fff",
      fontFamily: "'Kanit', sans-serif", flexShrink: 0,
    }}>
      {initials}
    </div>
  );
};

// ─── Play Button ──────────────────────────────────────────────────────────────
const PlayButton = ({ playing, onToggle }) => (
  <button
    onClick={onToggle}
    style={{
      width: 40, height: 40, borderRadius: "50%",
      backgroundColor: playing ? colors.teal : "transparent",
      border: `1.5px solid ${playing ? colors.teal : "rgba(255,255,255,0.2)"}`,
      display: "flex", alignItems: "center", justifyContent: "center",
      cursor: "pointer", transition: "all 0.2s ease", flexShrink: 0,
    }}
  >
    {playing ? (
      <div style={{ display: "flex", gap: "3px" }}>
        <div style={{ width: 3, height: 12, backgroundColor: "#1a1a1a", borderRadius: 2 }} />
        <div style={{ width: 3, height: 12, backgroundColor: "#1a1a1a", borderRadius: 2 }} />
      </div>
    ) : (
      <div style={{
        width: 0, height: 0,
        borderTop: "6px solid transparent",
        borderBottom: "6px solid transparent",
        borderLeft: `10px solid ${colors.teal}`,
        marginLeft: 3,
      }} />
    )}
  </button>
);

// ─── Thumbs up / down — the same icon as the Radio screen's: a thumb that
// fills in teal (up) or red (down) when it's the track's reaction ──
const THUMB_PATH = "M7 22V11l5-8 1.5 1L12 11h7a2 2 0 012 2.3l-1.6 7A2 2 0 0117.4 22H7z";
const ThumbIcon = ({ down = false, active = false, size = 19 }) => {
  const stroke = active ? (down ? "#ff6b6b" : colors.teal) : colors.textSecondary;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ transform: down ? "rotate(180deg)" : "none", display: "block" }}>
      <path d={THUMB_PATH} stroke={stroke} strokeWidth="1.7" strokeLinejoin="round" fill={active ? stroke : "none"} fillOpacity={active ? 0.25 : 0} />
    </svg>
  );
};

// ─── Track Card ───────────────────────────────────────────────────────────────
// rating: 1 (thumbs up), -1 (thumbs down) or null, the listener's saved
// reaction to this track (shared with the Radio screen's thumbs).
// onRate(track, value) saves a new one; value 0 takes it back.
const TrackCard = ({ track, isPlaying, onTogglePlay, index, rating = null, onRate, onTip }) => {
  const [hovered, setHovered] = useState(false);
  const reaction = rating === 1 ? 'liked' : rating === -1 ? 'dislike' : null;

  // Tapping the lit thumb again clears it, same as on the Radio screen
  const handleReaction = (type) => {
    const value = type === 'liked' ? 1 : -1;
    onRate?.(track, rating === value ? 0 : value);
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        backgroundColor: hovered ? colors.bgCardHover : colors.bgCard,
        borderRadius: "16px",
        padding: "16px",
        marginBottom: "12px",
        border: `1px solid ${isPlaying ? colors.teal : colors.border}`,
        boxShadow: isPlaying ? `0 0 20px rgba(93,235,215,0.1)` : "none",
        transition: "all 0.2s ease",
        animation: `fadeSlideUp 0.4s ease ${index * 0.07}s forwards`,
        opacity: 0,
        cursor: "pointer",
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* ── Artist row ── */}
      <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
        <Avatar name={track.artist} size={32} coverUrl={track.coverUrl} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: "13px", fontWeight: "600", color: colors.text, fontFamily: "'Kanit', sans-serif" }}>
            {track.artist}
          </div>
          <div style={{ fontSize: "11px", color: colors.muted, fontFamily: "'Kanit', sans-serif" }}>
            {track.album}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          {track.similarTo && (
            <div style={{
              fontSize: "10px", color: colors.muted,
              fontFamily: "'Kanit', sans-serif", flexShrink: 0,
              fontStyle: "italic",
            }}>
              similar to {track.similarTo}
            </div>
          )}
        </div>
      </div>

      {/* ── Track info + controls ── */}
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <PlayButton playing={isPlaying} onToggle={() => onTogglePlay(track.id)} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontSize: "15px", fontWeight: "600", color: colors.text,
            fontFamily: "'Kanit', sans-serif",
            whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
          }}>
            {track.trackTitle}
          </div>
          <div style={{ fontSize: "12px", color: colors.textSecondary, fontFamily: "'Kanit', sans-serif", marginTop: "2px" }}>
            {track.genre}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "4px", flexShrink: 0 }}>
          {isPlaying
            ? <WaveformIcon playing={true} />
            : <div style={{ fontSize: "12px", color: colors.muted, fontFamily: "'Kanit', sans-serif" }}>{track.duration}</div>
          }
        </div>
      </div>

      {/* ── Actions ── */}
      <div style={{
        marginTop: "12px", paddingTop: "12px",
        borderTop: `1px solid ${colors.border}`,
        display: "flex", justifyContent: "flex-end", gap: "8px",
        alignItems: "center",
      }}>
       <button
        onClick={() => handleReaction('dislike')}
        title="Thumbs down"
        style={{
          background: "none", border: "none",
          cursor: "pointer",
          color: reaction === 'dislike' ? "#ff6b6b" : colors.muted,
          fontSize: "12px",
          fontFamily: "'Kanit', sans-serif", padding: "4px 8px",
          transition: "color 0.2s ease",
          display: "flex", alignItems: "center", gap: "4px",
        }}
        >
          <ThumbIcon down active={reaction === 'dislike'} />
        </button>
        <button
          onClick={() => handleReaction('liked')}
          title="Thumbs up"
          style={{
            background: "none", border: "none",
            cursor: "pointer",
            color: reaction === 'liked' ? colors.teal : colors.muted,
            fontSize: "12px",
            fontFamily: "'Kanit', sans-serif", padding: "4px 8px",
            transition: "color 0.2s ease",
            display: "flex", alignItems: "center", gap: "4px",
          }}
        >
          <ThumbIcon active={reaction === 'liked'} />
        </button>
        <button
          onClick={() => onTip?.(track)}
          title="Tip this artist"
          style={{
          background: "none", border: `1px solid ${colors.teal}`,
          color: colors.teal, fontSize: "12px", cursor: "pointer",
          fontFamily: "'Kanit', sans-serif", padding: "4px 12px",
          borderRadius: "20px", transition: "all 0.2s",
        }}>
          <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
            <TipHeartIcon size={13} />
            Tip
          </span>
        </button>
      </div>
    </div>
  );
};

// ─── Seed Artist Pills ────────────────────────────────────────────────────────
const SeedArtistPills = ({ artists }) => {
  if (!artists || artists.length === 0) return null;
  return (
    <div style={{ marginBottom: "20px" }}>
      <div style={{ fontSize: "11px", color: colors.muted, fontFamily: "'Kanit', sans-serif", letterSpacing: "0.8px", textTransform: "uppercase", marginBottom: "8px" }}>
        Based on your taste for
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
        {artists.map((artist, i) => (
          <div key={i} style={{
            fontSize: "12px", fontWeight: "600",
            color: colors.teal,
            backgroundColor: colors.tealGlow,
            border: `1px solid ${colors.teal}`,
            borderRadius: "20px",
            padding: "4px 12px",
            fontFamily: "'Kanit', sans-serif",
          }}>
            {typeof artist === 'string' ? artist : artist.name}
          </div>
        ))}
      </div>
    </div>
  );
};

// ─── Home Screen ──────────────────────────────────────────────────────────────
export default function HomeScreen({ setScreen }) {
  const [user, setUser] = useState(null);
  const [feed, setFeed] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeNav, setActiveNav] = useState("home");
  const { playStandaloneTrack, currentTrack, isPlaying, togglePlay } = usePlayer();
  const { openTip } = useUI();

  // Tip button on a track card: the tip goes to whoever made the track
  const handleTip = (track) => openTip({
    type: 'track',
    title: track.trackTitle,
    artist: track.artist,
    album: track.album,
    coverUrl: track.coverUrl,
  });
  // The listener's saved thumbs, keyed "title|artist" (the same ratings the
  // Radio screen shows and uses to shape its stations)
  const [ratings, setRatings] = useState({});

  useEffect(() => {
    getTrackRatings()
      .then((data) => {
        const saved = {};
        (data.ratings || []).forEach(r => { saved[`${r.title}|${r.artist}`] = r.rating; });
        setRatings(prev => ({ ...saved, ...prev }));
      })
      .catch(err => console.log('Failed to fetch ratings:', err));
  }, []);

  // Light the thumb straight away, save it to the listener's account, and put
  // it back if the save fails. A new thumbs up or down also counts toward the
  // track's overall like / dislike tally, as before.
  const handleRate = async (track, value) => {
    const key = `${track.trackTitle}|${track.artist}`;
    const previous = ratings[key] ?? null;
    setRatings(prev => ({ ...prev, [key]: value || null }));
    try {
      await rateTrack({ title: track.trackTitle, artist: track.artist, album: track.album, genre: track.genre }, value);
      if (value !== 0) {
        const token = await getToken();
        fetch(`http://localhost:5000/api/auth/tracks/${value === 1 ? 'like' : 'dislike'}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ title: track.trackTitle, artist: track.artist }),
        }).catch(() => {});
      }
    } catch (err) {
      console.log('Failed to rate track:', err);
      setRatings(prev => ({ ...prev, [key]: previous }));
    }
  };

  useEffect(() => {
    const loadFeed = async () => {
      try {
        const me = await getMe();
        setUser(me);

        const token = await getToken();
        const res = await fetch('http://localhost:5000/api/auth/home/feed?limit=20', {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        const data = await res.json();

        // ── Map real API fields onto the shape TrackCard expects ──
        const mapped = (data.tracks || []).map((track, i) => ({
          id: `${track.title}|${track.artist}`,
          trackTitle: track.title,
          artist: track.artist,
          album: track.album,
          genre: track.genre,
          duration: formatDuration(track.length_seconds),
          coverUrl: track.coverUrl,
          audioUrl: track.audioUrl,
          similarTo: track.similarTo,
          // ── Stubbed fields — build out later ──
          plays: null,
          isNew: false,
          postedAt: null,
        }));

        setFeed(mapped);
      } catch (err) {
        console.log('Could not load feed:', err);
      } finally {
        setLoading(false);
      }
    };
    loadFeed();
  }, []);

  const handleTogglePlay = (trackId) => {
    const track = feed.find(t => t.id === trackId);
    if (!track) return;

    const isCurrentlyPlaying =
      currentTrack?.title === track.trackTitle &&
      currentTrack?.artist === track.artist;

    if (isCurrentlyPlaying) {
      togglePlay();
    } else {
      playStandaloneTrack({
        title: track.trackTitle,
        artist: track.artist,
        album: track.album,
        genre: track.genre,
        coverUrl: track.coverUrl,
        audioUrl: track.audioUrl,
      });
    }
  };

  const isTrackPlaying = (trackId) => {
    const track = feed.find(t => t.id === trackId);
    if (!track) return false;
    return (
      currentTrack?.title === track.trackTitle &&
      currentTrack?.artist === track.artist &&
      isPlaying
    );
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Kanit:wght@300;400;500;600;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Kanit', sans-serif; }
        body { background: #222222; }
        @keyframes fadeSlideUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes wave {
          from { transform: scaleY(0.3); }
          to { transform: scaleY(1); }
        }
        ::-webkit-scrollbar { display: none; }
      `}</style>

      <div style={{
        minHeight: "100vh", width: "100%", backgroundColor: colors.bgDeep,
        display: "flex", alignItems: "flex-start", justifyContent: "center",
        fontFamily: "'Kanit', sans-serif",
      }}>

        <div style={{
          width: "375px",
          height: "750px",
          backgroundColor: colors.bg,
          borderRadius: "40px",
          boxShadow: "0 40px 120px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.05)",
          position: "relative",
          overflow: "hidden",
          marginTop: "40px",
          marginBottom: "40px",
          display: "flex",
          flexDirection: "column",
        }}>

          <AppHeader user={user} />

          <div id="main-content" role="main" tabIndex={-1} style={{
            flex: 1, overflowY: "auto", overflowX: "hidden",
            paddingTop: "20px", width: "100%",
            boxSizing: "border-box", minHeight: 0,
          }}>
            <h1 className="sr-only">Home</h1>
            <div style={{ padding: "0 16px 20px", width: "100%", boxSizing: "border-box" }}>

              {/* Greeting */}
              <div style={{ marginBottom: "20px" }}>
                <div style={{
                  fontSize: "22px", fontWeight: "700", color: colors.text,
                  fontFamily: "'Kanit', sans-serif", letterSpacing: "-0.3px",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    Hey {user?.username || "there"}
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                      <path d="M7 11.5V6a1.5 1.5 0 0 1 3 0v4.5" stroke="#5DEBD7" strokeWidth="1.8" strokeLinecap="round"/>
                      <path d="M10 7.5V5a1.5 1.5 0 0 1 3 0v5" stroke="#5DEBD7" strokeWidth="1.8" strokeLinecap="round"/>
                      <path d="M13 6.5V5a1.5 1.5 0 0 1 3 0v6" stroke="#5DEBD7" strokeWidth="1.8" strokeLinecap="round"/>
                      <path d="M16 8.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6v-1a1.5 1.5 0 0 1 3 0" stroke="#5DEBD7" strokeWidth="1.8" strokeLinecap="round"/>
                    </svg>
                  </div>
                </div>
                <div style={{ fontSize: "14px", color: colors.textSecondary, fontFamily: "'Kanit', sans-serif", marginTop: "4px" }}>
                  Here's what we think you'll love.
                </div>
              </div>

              {/* Seed artist pills from onboarding */}
              <SeedArtistPills artists={user?.favorite_artists} />

              {/* Feed */}
              {loading ? (
                <div style={{ textAlign: "center", color: colors.muted, fontFamily: "'Kanit', sans-serif", fontSize: "14px", paddingTop: "40px" }}>
                  Building your feed...
                </div>
              ) : feed.length === 0 ? (
                <div style={{ textAlign: "center", color: colors.muted, fontFamily: "'Kanit', sans-serif", fontSize: "14px", paddingTop: "40px" }}>
                  Play some tracks to personalize your feed.
                </div>
              ) : (
                feed.map((track, i) => (
                  <TrackCard
                    key={track.id}
                    track={track}
                    index={i}
                    isPlaying={isTrackPlaying(track.id)}
                    onTogglePlay={handleTogglePlay}
                    rating={ratings[`${track.trackTitle}|${track.artist}`] ?? null}
                    onRate={handleRate}
                    onTip={handleTip}
                  />
                ))
              )}

            </div>
          </div>

          <MiniPlayer />

          <FooterNav
            activeTab={activeNav}
            onTabPress={(tab) => {
              setActiveNav(tab);
              if (tab === "search") setScreen("search");
              if (tab === "mymusic") setScreen("mymusic");
              if (tab === "radio") setScreen("radio");
              if (tab === "bulletin") setScreen("bulletin");
            }}
          />

          <FullPlayer />
          <ProfilePanel />
          <MessagesLayer />
          <ReportSheet />
          <PublicPlaylistPanel />
          <TipPanel />

        </div>
      </div>
    </>
  );
}