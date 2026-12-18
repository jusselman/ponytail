const fs = require('fs');
const crypto = require('crypto');
const sharp = require('sharp');
const { cleanDeep } = require('./cleanText');
const path = require('path');

// ── Upload safety ──
// The browser says what kind of file it is sending (file.mimetype), and the
// original filename comes from the user's computer. Neither can be trusted: a
// file named "photo.html" labelled "image/png" would otherwise be saved as
// .html and served from /uploads as a web page on our own domain.
//
// So: (1) the server picks the extension from a fixed list, never the original
// filename, and (2) after the file is saved we read its first bytes and check
// they really are that kind of file. Anything that fails is deleted.

const ALLOWED = {
  // images
  'image/jpeg':  { ext: '.jpg',  kind: 'image', sig: ['jpeg'] },
  'image/png':   { ext: '.png',  kind: 'image', sig: ['png'] },
  'image/webp':  { ext: '.webp', kind: 'image', sig: ['webp'] },
  'image/gif':   { ext: '.gif',  kind: 'image', sig: ['gif'] },
  // audio
  'audio/mpeg':  { ext: '.mp3',  kind: 'audio', sig: ['id3', 'mpegFrame'] },
  'audio/mp3':   { ext: '.mp3',  kind: 'audio', sig: ['id3', 'mpegFrame'] },
  'audio/wav':   { ext: '.wav',  kind: 'audio', sig: ['wav'] },
  'audio/x-wav': { ext: '.wav',  kind: 'audio', sig: ['wav'] },
  'audio/wave':      { ext: '.wav', kind: 'audio', sig: ['wav'] },
  'audio/vnd.wave':  { ext: '.wav', kind: 'audio', sig: ['wav'] },
  'audio/mp4':   { ext: '.m4a',  kind: 'audio', sig: ['ftyp'] },
  'audio/x-m4a': { ext: '.m4a',  kind: 'audio', sig: ['ftyp'] },   // what browsers call .m4a
  'audio/m4a':   { ext: '.m4a',  kind: 'audio', sig: ['ftyp'] },
  'audio/aac':   { ext: '.aac',  kind: 'audio', sig: ['id3', 'mpegFrame'] },
  'audio/x-aac': { ext: '.aac',  kind: 'audio', sig: ['id3', 'mpegFrame'] },
  'audio/ogg':   { ext: '.ogg',  kind: 'audio', sig: ['ogg'] },
};

// When a file's name doesn't match its contents (a PNG screenshot renamed to
// .jpg, a WebP saved as .jpg), the browser reports the wrong type. What the
// bytes really are decides instead, as long as it's an allowed format of the
// same kind. Checked in this order.
const FORMATS = [
  { ext: '.jpg',  kind: 'image', sig: ['jpeg'] },
  { ext: '.png',  kind: 'image', sig: ['png'] },
  { ext: '.webp', kind: 'image', sig: ['webp'] },
  { ext: '.gif',  kind: 'image', sig: ['gif'] },
  { ext: '.wav',  kind: 'audio', sig: ['wav'] },
  { ext: '.ogg',  kind: 'audio', sig: ['ogg'] },
  { ext: '.m4a',  kind: 'audio', sig: ['ftyp'] },
  { ext: '.mp3',  kind: 'audio', sig: ['id3', 'mpegFrame'] },
];
const MIME_FOR_EXT = {
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif',
  '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.aac': 'audio/aac',
};

// Extensions /uploads is allowed to serve. Anything else 404s.
const SERVABLE_EXTENSIONS = new Set(Object.values(ALLOWED).map((a) => a.ext));

const ascii = (buf, start, end) => buf.subarray(start, end).toString('latin1');

// "Magic bytes": the fixed signature each format starts with
const SIGNATURES = {
  jpeg:      (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png:       (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  gif:       (b) => ['GIF87a', 'GIF89a'].includes(ascii(b, 0, 6)),
  webp:      (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
  wav:       (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WAVE',
  ogg:       (b) => ascii(b, 0, 4) === 'OggS',
  ftyp:      (b) => ascii(b, 4, 8) === 'ftyp',
  id3:       (b) => ascii(b, 0, 3) === 'ID3',
  mpegFrame: (b) => b[0] === 0xff && (b[1] & 0xe0) === 0xe0, // MP3 / AAC (ADTS) frame sync
};

const extensionFor = (mimetype) => ALLOWED[mimetype]?.ext;

// For multer's fileFilter. kind = 'image' | 'audio'
const isAllowed = (mimetype, kind) => ALLOWED[mimetype]?.kind === kind;

// For multer's diskStorage filename: `${prefix}-${userId}-${timestamp}${ext}`
// Random, unguessable names. They used to carry the uploader's user ID and the
// upload time, which told anyone holding a link who uploaded it and when, and
// made other files' names easier to guess.
const safeFilename = (prefix, mimetype) =>
  `${prefix}-${crypto.randomUUID()}${extensionFor(mimetype)}`;

const readHead = (filePath) => {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(16);
    const n = fs.readSync(fd, buf, 0, 16, 0);
    return buf.subarray(0, n);
  } finally {
    fs.closeSync(fd);
  }
};

// What a saved file really is: { ext } when its bytes are an allowed format of
// the kind it claimed to be (image or audio), or null when they aren't.
const detectFormat = (file) => {
  const rule = ALLOWED[file.mimetype];
  if (!rule) return null;
  let head;
  try { head = readHead(file.path); } catch { return null; }
  const matches = (sig) => sig.some((name) => SIGNATURES[name](head));
  if (matches(rule.sig)) return { ext: rule.ext };            // it is what it said
  const actual = FORMATS.find((f) => f.kind === rule.kind && matches(f.sig));
  return actual ? { ext: actual.ext } : null;
};

// Give a mislabelled file the extension of what it really is, in place, so the
// route builds its URL from the corrected name
const renameTo = (file, ext) => {
  if (path.extname(file.filename) === ext) return;
  const filename = file.filename.slice(0, -path.extname(file.filename).length) + ext;
  const newPath = path.join(path.dirname(file.path), filename);
  fs.renameSync(file.path, newPath);
  file.filename = filename;
  file.path = newPath;
  file.mimetype = MIME_FOR_EXT[ext] || file.mimetype;
};

const removeQuietly = (filePath) => fs.unlink(filePath, () => {});

// ── Image clean-up (SECURITY_RISKS.md SR-15) ──
// Phone photos carry EXIF metadata: camera, time taken and often the GPS
// position where the photo was taken. The privacy policy says Ponytail never
// collects precise location, so every uploaded image is decoded and saved
// again with sharp, which keeps only the pixels. That also turns phone photos
// the right way up, caps their size, and drops anything hidden inside a file
// that only pretends to be an image.
const MAX_IMAGE_SIDE = 2048;
const OUTPUT = {
  '.jpg':  (img) => img.jpeg({ quality: 85, mozjpeg: true }),
  '.png':  (img) => img.png({ compressionLevel: 9 }),
  '.webp': (img) => img.webp({ quality: 85 }),
  '.gif':  (img) => img.gif(),
};

const cleanImage = async (filePath) => {
  const ext = path.extname(filePath).toLowerCase();
  const animated = ext === '.gif' || ext === '.webp';
  let img = sharp(filePath, { animated, limitInputPixels: 40_000_000 });
  // Turn by the EXIF orientation before it's dropped (still images only)
  if (!animated) img = img.rotate();
  img = img.resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: 'inside', withoutEnlargement: true });
  const data = await OUTPUT[ext](img).toBuffer();   // metadata is not copied
  await fs.promises.writeFile(filePath, data);
  return sha256(data);
};

// Fingerprint of a stored file's exact bytes
const sha256 = (data) => require('crypto').createHash('sha256').update(data).digest('hex');

// Is this image's fingerprint on the list of images removed as intimate images
// shared without consent (TAKE IT DOWN Act; migration 028)? An identical
// re-upload is refused. Loaded lazily so scripts that only move files don't
// open a database connection.
const isBlockedImage = async (hash) => {
  try {
    const db = require('../config/db');
    const { rows } = await db.query('SELECT 1 FROM blocked_image_hashes WHERE sha256 = $1', [hash]);
    return rows.length > 0;
  } catch (err) {
    if (err.code === '42P01') return false;   // migration 028 not run yet
    throw err;
  }
};

// Express middleware: run straight after a multer middleware. Checks every
// saved file; if any one is not what it claims to be, deletes all of them and
// answers 400 so nothing half-saved is left behind.
const verifyUploads = (req, res, next) => {
  // Upload forms are read by multer after index.js's text cleaning has run, so
  // clean their text fields here (SECURITY_RISKS.md SR-61)
  if (req.body && typeof req.body === 'object') cleanDeep(req.body);

  const files = [
    ...(req.file ? [req.file] : []),
    ...(Array.isArray(req.files) ? req.files : Object.values(req.files || {}).flat()),
  ];
  if (files.length === 0) return next();

  const reject = (file) => {
    files.forEach((f) => removeQuietly(f.path));
    return res.status(400).json({
      error: file.mimetype.startsWith('audio/')
        ? "That audio file couldn't be read. Please use an MP3, M4A, WAV, AAC or OGG file."
        : "That image couldn't be read. Please use a JPG, PNG, WEBP or GIF image.",
    });
  };

  const detected = files.map(detectFormat);
  const badIndex = detected.findIndex((d) => !d);
  if (badIndex !== -1) return reject(files[badIndex]);

  try {
    files.forEach((f, i) => renameTo(f, detected[i].ext));
  } catch (err) {
    files.forEach((f) => removeQuietly(f.path));
    return next(err);
  }

  // Strip metadata from every image before any route sees it. A file whose
  // header looked right but won't decode is treated like any other bad image.
  const images = files.filter((f, i) => detected[i] && MIME_FOR_EXT[detected[i].ext]?.startsWith('image/'));
  Promise.all(images.map((f) => cleanImage(f.path).catch(() => { throw f; })))
    .then(async (hashes) => {
      // A copy of an image removed for being shared without consent: refuse it
      // (and say no more than needed, so the check can't be probed)
      const blocked = await Promise.all(hashes.map(isBlockedImage)).catch(() => []);
      if (blocked.some(Boolean)) {
        files.forEach((f) => removeQuietly(f.path));
        res.status(400).json({ error: "This image can't be uploaded to Ponytail.", code: 'IMAGE_BLOCKED' });
        return;
      }
      // If the route ends up answering with an error (validation, not found,
      // a failed DB write...), nothing points at these files, so remove them
      // rather than leaving orphans in assets/uploads. Routes that succeed
      // keep them.
      res.on('finish', () => {
        if (res.statusCode >= 400) files.forEach((f) => removeQuietly(f.path));
      });
      next();
    })
    .catch((badFile) => reject(badFile));
};

// Static-serving guard for /uploads: only known media extensions, and the
// response is sandboxed so even a mislabelled file can never run script.
const guardUploadsStatic = (req, res, next) => {
  const ext = path.extname(req.path).toLowerCase();
  if (!SERVABLE_EXTENSIONS.has(ext)) return res.status(404).end();
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
};

// Resolve a stored /uploads/ URL to a path inside uploadDir, or null.
// path.basename strips any "../" so a crafted URL can never point outside it.
const uploadPathFromUrl = (uploadDir, publicUrl) => {
  const name = String(publicUrl || '').split('/uploads/')[1];
  if (!name) return null;
  const base = path.basename(decodeURIComponent(name));
  return base ? path.join(uploadDir, base) : null;
};

// ── Limits on the rest of an upload form (SECURITY_RISKS.md SR-16) ──
// Besides the file's size: how many text fields, how big each can be, and how
// many parts in all, so a request can't be padded with thousands of fields.
const FORM_LIMITS = { fields: 20, fieldSize: 64 * 1024, parts: 30 };

// ── The one folder every upload route writes to ──
const UPLOAD_DIR = path.join(__dirname, '../../assets/uploads');

// Best-effort removal of a stored upload, given the public URL saved in the DB.
// Never throws: a file that's already gone shouldn't block the delete that
// called this. URLs that don't point into /uploads/ (seed catalog, external
// images) resolve to null and are left alone.
const deleteUploadedFile = (publicUrl) => {
  if (!publicUrl) return;
  try {
    const filePath = uploadPathFromUrl(UPLOAD_DIR, publicUrl);
    if (!filePath) return;
    fs.unlink(filePath, (err) => {
      if (err && err.code !== 'ENOENT') console.error('Failed to delete upload file:', filePath, err.message);
    });
  } catch (err) {
    console.error('Failed to resolve upload file path for deletion:', err.message);
  }
};

module.exports = {
  FORM_LIMITS,
  sha256,
  UPLOAD_DIR,
  cleanImage,
  deleteUploadedFile,
  isAllowed,
  extensionFor,
  safeFilename,
  verifyUploads,
  guardUploadsStatic,
  uploadPathFromUrl,
};
