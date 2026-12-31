/**
 * Epix BTS & Announcements routes.
 * Source: photographer-dashboard/src/app/dashboard/bts/page.tsx
 * Tables: bts_posts, announcements
 */

const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const router = express.Router();
const supabase = require('../services/supabase');
const logger = require('../../utils/logger');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Fields a moderator may change from the detail view. Anything else in the
// body (counters, foreign keys, other admins' ownership) is dropped.
const POST_MODERATION_FIELDS = [
  'title', 'caption', 'category', 'shoot_type', 'visibility',
  'is_active', 'expires_at', 'scheduled_for', 'media_url', 'media_type',
];
const ANNOUNCEMENT_MODERATION_FIELDS = [
  'title', 'description', 'content', 'tag', 'cta', 'category', 'visibility',
  'is_active', 'is_published', 'expires_at', 'scheduled_for', 'media_url', 'media_type', 'image_url',
];

// ── Media uploads ----------------------------------------------------------
// BTS and announcement media live in the public Supabase Storage `media`
// bucket (same bucket the photographer app already reads BTS media from).
const MEDIA_BUCKET = 'media';
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB
const IMAGE_MIME_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
]);
const VIDEO_MIME_TYPES = new Set([
  'video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v',
]);
const MIME_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter(req, file, cb) {
    const mime = String(file.mimetype || '').toLowerCase();
    if (IMAGE_MIME_TYPES.has(mime) || VIDEO_MIME_TYPES.has(mime)) return cb(null, true);
    const err = new Error(
      'Unsupported file type. Upload an image (JPG, PNG, WebP, GIF, AVIF) or video (MP4, WebM, MOV).'
    );
    err.code = 'UNSUPPORTED_MEDIA_TYPE';
    cb(err);
  },
});

function receiveSingleMedia(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File is too large. Maximum size is 100 MB.' });
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: 'Upload a single media file in the "file" field.' });
    }
    return res.status(400).json({ error: err.message || 'Upload failed' });
  });
}

// POST /api/epix/bts/upload?kind=bts|announcement — multipart field "file"
router.post('/upload', receiveSingleMedia, async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No media file received' });
    const mime = String(req.file.mimetype || '').toLowerCase();
    const mediaType = IMAGE_MIME_TYPES.has(mime) ? 'image' : 'video';
    const kindRaw = String(req.query.kind || req.body?.kind || 'bts').toLowerCase();
    const folder = kindRaw === 'announcement' ? 'announcements' : 'bts';
    const ext = MIME_EXTENSIONS[mime] || (mediaType === 'image' ? 'jpg' : 'mp4');
    const owner = String(req.epixAdminId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '');
    const objectPath = `${folder}/${owner}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    const { data, error } = await supabase.uploadObject(MEDIA_BUCKET, objectPath, req.file.buffer, mime);
    if (error) {
      logger.error('[epix] bts upload storage error:', error);
      return res.status(502).json({ error: 'Could not store the file. Please try again.' });
    }
    res.status(201).json({
      url: data.publicUrl,
      media_type: mediaType,
      path: data.path,
      size: req.file.size,
      name: req.file.originalname || '',
    });
  } catch (err) {
    logger.error('[epix] bts upload error:', err);
    res.status(500).json({ error: 'Upload failed' });
  }
});

function pickModerationFields(body, allowed) {
  const patch = {};
  for (const key of allowed) {
    if (body && Object.prototype.hasOwnProperty.call(body, key)) patch[key] = body[key];
  }
  return patch;
}

/** Ownership scope: only rows this admin created or owns may be moderated. */
function ownerScope(adminId, id) {
  return `id=eq.${id}&or=(admin_id.eq.${adminId},owner_admin_id.eq.${adminId},created_by.eq.${adminId})`;
}

function announceScope(adminId, id) {
  return `id=eq.${id}&or=(created_by_admin.eq.${adminId},created_by.eq.${adminId},owner_admin_id.eq.${adminId},admin_id.eq.${adminId})`;
}

function sendSupabaseError(res, error, fallback) {
  const message = typeof error === 'string' ? error : error?.message;
  if (message && /row-level security|permission denied/i.test(message)) {
    return res.status(403).json({ error: 'You do not own this item' });
  }
  return res.status(502).json({ error: message || fallback });
}

// GET /api/epix/bts — list BTS posts
router.get('/posts', async (req, res) => {
  try {
    const adminId = req.epixAdminId;
    const { data, error } = await supabase.select(
      'bts_posts',
      `select=*&or=(admin_id.eq.${adminId},owner_admin_id.eq.${adminId},created_by.eq.${adminId})&order=created_at.desc&limit=50`
    );
    if (error) return res.status(502).json({ error });
    res.json({ posts: data || [] });
  } catch (err) {
    logger.error('[epix] bts posts error:', err);
    res.status(500).json({ error: 'Failed to load BTS posts' });
  }
});

// POST /api/epix/bts/posts — create a BTS post
router.post('/posts', async (req, res) => {
  try {
    // bts_posts.expires_at is NOT NULL with no default; default to one year out.
    const expiresAt = req.body.expires_at || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase.insert('bts_posts', {
      ...req.body,
      expires_at: expiresAt,
      created_by: req.epixAdminId,
      admin_id: req.epixAdminId,
      owner_admin_id: req.epixAdminId,
    });
    if (error) return res.status(502).json({ error });
    res.status(201).json({ post: data?.[0] });
  } catch (err) {
    logger.error('[epix] bts create error:', err);
    res.status(500).json({ error: 'Failed to create BTS post' });
  }
});

// GET /api/epix/bts/announcements — list announcements
router.get('/announcements', async (req, res) => {
  try {
    const adminId = req.epixAdminId;
    const { data, error } = await supabase.select(
      'announcements',
      `select=*&or=(created_by_admin.eq.${adminId},created_by.eq.${adminId},owner_admin_id.eq.${adminId},admin_id.eq.${adminId})&order=created_at.desc&limit=50`
    );
    if (error) return res.status(502).json({ error });
    res.json({ announcements: data || [] });
  } catch (err) {
    logger.error('[epix] announcements error:', err);
    res.status(500).json({ error: 'Failed to load announcements' });
  }
});

// POST /api/epix/bts/announcements — create an announcement
router.post('/announcements', async (req, res) => {
  try {
    const { data, error } = await supabase.insert('announcements', {
      ...req.body,
      admin_id: req.epixAdminId,
      owner_admin_id: req.epixAdminId,
      created_by: req.epixAdminId,
      created_by_admin: req.epixAdminId,
      is_active: req.body.is_active ?? true,
      is_published: req.body.is_published ?? true,
    });
    if (error) return res.status(502).json({ error });
    res.status(201).json({ announcement: data?.[0] });
  } catch (err) {
    logger.error('[epix] announcement create error:', err);
    res.status(500).json({ error: 'Failed to create announcement' });
  }
});

// ---- Detail + moderation -------------------------------------------------

// GET /api/epix/bts/posts/:id ?" single post for the moderation view
router.get('/posts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) return res.status(400).json({ error: 'Invalid post id' });
    const { data, error } = await supabase.select('bts_posts', `select=*&${ownerScope(req.epixAdminId, id)}&limit=1`);
    if (error) return sendSupabaseError(res, error, 'Failed to load the post');
    if (!data?.length) return res.status(404).json({ error: 'Post not found' });
    res.json({ post: data[0] });
  } catch (err) {
    logger.error('[epix] bts post detail error:', err);
    res.status(500).json({ error: 'Failed to load the post' });
  }
});

// PATCH /api/epix/bts/posts/:id ?" moderate (publish, expire, re-scope, edit)
router.patch('/posts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) return res.status(400).json({ error: 'Invalid post id' });
    const patch = pickModerationFields(req.body, POST_MODERATION_FIELDS);
    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: 'No modifiable fields supplied' });
    }
    const { data, error } = await supabase.update('bts_posts', `${ownerScope(req.epixAdminId, id)}&limit=1`, patch);
    if (error) return sendSupabaseError(res, error, 'Failed to update the post');
    if (!data?.length) return res.status(404).json({ error: 'Post not found' });
    logger.info(`[epix] bts post ${id} moderated by ${req.epixAdminId}: ${Object.keys(patch).join(',')}`);
    res.json({ post: data[0] });
  } catch (err) {
    logger.error('[epix] bts post update error:', err);
    res.status(500).json({ error: 'Failed to update the post' });
  }
});

// DELETE /api/epix/bts/posts/:id ?" remove a post outright
router.delete('/posts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) return res.status(400).json({ error: 'Invalid post id' });
    const { data, error } = await supabase.remove('bts_posts', `${ownerScope(req.epixAdminId, id)}&limit=1`);
    if (error) return sendSupabaseError(res, error, 'Failed to delete the post');
    if (!data?.length) return res.status(404).json({ error: 'Post not found' });
    logger.info(`[epix] bts post ${id} deleted by ${req.epixAdminId}`);
    res.json({ success: true });
  } catch (err) {
    logger.error('[epix] bts post delete error:', err);
    res.status(500).json({ error: 'Failed to delete the post' });
  }
});

// GET /api/epix/bts/announcements/:id ?" single announcement
router.get('/announcements/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) return res.status(400).json({ error: 'Invalid announcement id' });
    const { data, error } = await supabase.select('announcements', `select=*&${announceScope(req.epixAdminId, id)}&limit=1`);
    if (error) return sendSupabaseError(res, error, 'Failed to load the announcement');
    if (!data?.length) return res.status(404).json({ error: 'Announcement not found' });
    res.json({ announcement: data[0] });
  } catch (err) {
    logger.error('[epix] announcement detail error:', err);
    res.status(500).json({ error: 'Failed to load the announcement' });
  }
});

// PATCH /api/epix/bts/announcements/:id ?" moderate an announcement
router.patch('/announcements/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) return res.status(400).json({ error: 'Invalid announcement id' });
    const patch = pickModerationFields(req.body, ANNOUNCEMENT_MODERATION_FIELDS);
    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: 'No modifiable fields supplied' });
    }
    const { data, error } = await supabase.update('announcements', `${announceScope(req.epixAdminId, id)}&limit=1`, patch);
    if (error) return sendSupabaseError(res, error, 'Failed to update the announcement');
    if (!data?.length) return res.status(404).json({ error: 'Announcement not found' });
    logger.info(`[epix] announcement ${id} moderated by ${req.epixAdminId}: ${Object.keys(patch).join(',')}`);
    res.json({ announcement: data[0] });
  } catch (err) {
    logger.error('[epix] announcement update error:', err);
    res.status(500).json({ error: 'Failed to update the announcement' });
  }
});

// DELETE /api/epix/bts/announcements/:id ?" remove an announcement
router.delete('/announcements/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) return res.status(400).json({ error: 'Invalid announcement id' });
    const { data, error } = await supabase.remove('announcements', `${announceScope(req.epixAdminId, id)}&limit=1`);
    if (error) return sendSupabaseError(res, error, 'Failed to delete the announcement');
    if (!data?.length) return res.status(404).json({ error: 'Announcement not found' });
    logger.info(`[epix] announcement ${id} deleted by ${req.epixAdminId}`);
    res.json({ success: true });
  } catch (err) {
    logger.error('[epix] announcement delete error:', err);
    res.status(500).json({ error: 'Failed to delete the announcement' });
  }
});

module.exports = router;
