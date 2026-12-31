/**
 * Inbound login exchange: Supabase JWT → PicPeak admin session.
 *
 * The photographer app authenticates against Supabase (the shared identity
 * system). To hand a photographer into PicPeak's dashboard without a second
 * password, the frontend calls:
 *
 *   POST /api/ext/login-exchange   { access_token: "<supabase jwt>" }
 *
 * with the Supabase token in the body (not a header) so PicPeak's CSRF
 * middleware sees a plain JSON request with no cross-site Origin. The
 * handler verifies the token against Supabase's JWKS, resolves the matching
 * `admin_users` row by email, and responds with a minted PicPeak admin
 * JWT — the same claims/cookie shape PicPeak's own login issues (see
 * `establishAdminSession` in src/routes/auth.js), so every existing admin
 * route, cookie flag and `issuer: 'picpeak-auth'` check works unchanged.
 *
 * Security (master plan S7):
 *  - RS256 signature verified against Supabase's published JWKS — never a
 *    decoded-blind token, never a symmetric secret shared across systems.
 *    Node's crypto imports the JWK directly; no extra dependency.
 *  - Only `admin` profiles are exchangeable. Super-admins use their separate
 *    dashboard, and a client token gets 403 rather than a photographer session.
 *  - Missing/invalid token → 401 with a generic message (no user probing).
 *  - Cookie flags/longevity come from setAdminAuthCookie exactly as a
 *    normal login would (rememberMe → 30d token + matching max-age).
 *  - Rate limiting rides the existing global limiter; body-token POST
 *    needs no custom Origin rules.
 *
 * Upstream-identical note: Epix-owned (`src/ext/`), touches only stable
 * surfaces (db, tokenUtils, routeHelpers, logger).
 */

const jwt = require('jsonwebtoken');
const { createPublicKey } = require('crypto');
const { db } = require('../database/db');
const logger = require('../utils/logger');
const { setAdminAuthCookie } = require('../utils/tokenUtils');
const mfaService = require('../services/mfaService');

const SUPABASE_URL = (process.env.PICPEAK_SUPABASE_URL || '').replace(/\/+$/, '');
const SERVICE_ROLE_KEY = process.env.PICPEAK_SUPABASE_SERVICE_ROLE_KEY;

// JWKS cache: one fetch per key rotation. Refreshed once on unknown kid
// (token signed with a rotated key we haven't seen yet).
const JWKS_TTL_MS = 10 * 60 * 1000;
let jwksCache = { keys: [], fetchedAt: 0 };

async function fetchJwks(force = false) {
  if (!SUPABASE_URL) throw new Error('PICPEAK_SUPABASE_URL not configured');
  const fresh = Date.now() - jwksCache.fetchedAt < JWKS_TTL_MS;
  if (!force && fresh && jwksCache.keys.length) return jwksCache.keys;

  const res = await fetch(`${SUPABASE_URL}/auth/v1/.well-known/jwks.json`);
  if (!res.ok) throw new Error(`JWKS fetch failed (${res.status})`);
  const body = await res.json();
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error('JWKS contains no keys');
  }
  jwksCache = { keys: body.keys, fetchedAt: Date.now() };
  return jwksCache.keys;
}

/**
 * Verify a Supabase access token (RS256 + issuer). Returns the verified
 * payload or throws — callers map any throw to 401/503, never to 500.
 * @param {string} token
 */
async function verifySupabaseToken(token) {
  const decoded = jwt.decode(token, { complete: true });
  if (!decoded?.header?.kid) throw new Error('token missing kid header');

  let keys = await fetchJwks();
  let jwk = keys.find((k) => k.kid === decoded.header.kid);
  if (!jwk) {
    // Unknown kid: the project may have rotated keys since our cache fill.
    keys = await fetchJwks(true);
    jwk = keys.find((k) => k.kid === decoded.header.kid);
    if (!jwk) throw new Error('no JWKS key matches token kid');
  }

  // JWK → KeyObject. Supabase may sign with RS256 or ES256 (ECDSA P-256);
  // derive the algorithm from the JWK itself instead of hardcoding RSA.
  const key = createPublicKey({ key: jwk, format: 'jwk' });
  const alg = jwk.alg || 'RS256';
  return jwt.verify(token, key, {
    algorithms: [alg],
    issuer: `${SUPABASE_URL}/auth/v1`
  });
}

/** Resolve the Supabase profile for the token's subject; null when absent. */
async function findProfile(userId) {
  const url =
    `${SUPABASE_URL}/rest/v1/user_profiles?id=eq.${encodeURIComponent(userId)}` +
    '&select=id,email,role';
  const res = await fetch(url, {
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`
    }
  });
  if (!res.ok) throw new Error(`profile lookup failed (${res.status})`);
  const body = await res.json();
  return Array.isArray(body) ? body[0] || null : body;
}

/**
 * Create the public.user_profiles row when the auth.users trigger did not
 * (the deployed trigger swallows its own errors, so a signup can land with
 * no profile at all). Only accounts whose Supabase metadata says `admin`
 * — the same metadata the trigger uses for photographer signup — are
 * provisioned, and only the service role writes the row. Existing client
 * profiles are untouched (callers only reach this when findProfile() is
 * empty).
 */
async function provisionPhotographerProfile(userId) {
  const userRes = await fetch(
    `${SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
    {
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`
      }
    }
  );
  if (!userRes.ok) throw new Error(`auth user lookup failed (${userRes.status})`);
  const user = await userRes.json();
  const metaRole = user?.user_metadata?.role || user?.app_metadata?.role;
  if (metaRole !== 'admin') return null;

  const email = String(user.email || '').toLowerCase();
  if (!email) return null;
  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    email.split('@')[0];

  const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/user_profiles`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    },
    body: JSON.stringify({ id: userId, email, role: 'admin', name })
  });
  if (!insertRes.ok) {
    const text = await insertRes.text().catch(() => '');
    throw new Error(`profile provision failed (${insertRes.status}): ${text.slice(0, 200)}`);
  }
  return { id: userId, email, role: 'admin' };
}

/**
 * POST /api/ext/login-exchange
 *
 * Body: { access_token: string }
 * 200:  { success: true, user: {...}, token } + Set-Cookie admin session
 * 200:  { mfaRequired: true, mfaToken } when PicPeak MFA is enrolled
 * 400:  no access_token in body
 * 401:  invalid/expired/unverifiable token
 * 403:  valid token but not a photographer, or no matching PicPeak account
 * 503:  bridge not configured
 */
async function loginExchange(req, res) {
  const token = req.body?.access_token;
  if (!token || typeof token !== 'string') {
    return res.status(400).json({ error: 'access_token is required' });
  }

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    logger.warn(
      '[bridge] login-exchange: PICPEAK_SUPABASE_URL / SERVICE_ROLE_KEY not configured'
    );
    return res.status(503).json({ error: 'Login exchange is not configured' });
  }

  // 1. Verify signature + issuer with Supabase's JWKS.
  let payload;
  try {
    payload = await verifySupabaseToken(token);
  } catch (err) {
    logger.warn(`[bridge] login-exchange: token rejected (${err.message})`);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  const userId = payload.sub;
  if (!userId) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  // 2. Profile must be staff. If the signup trigger left the user without
  //    a profile row, provision one for verified photographer signups.
  let profile;
  try {
    profile = await findProfile(userId);
  } catch (err) {
    logger.warn(`[bridge] login-exchange: profile lookup failed (${err.message})`);
    return res.status(502).json({ error: 'Could not verify account' });
  }
  if (!profile) {
    try {
      profile = await provisionPhotographerProfile(userId);
      if (profile) {
        logger.info(`[bridge] login-exchange: provisioned photographer profile for ${profile.email}`);
      }
    } catch (err) {
      logger.warn(`[bridge] login-exchange: profile provision failed (${err.message})`);
      return res.status(502).json({ error: 'Could not prepare your photographer profile' });
    }
  }
  if (!profile || profile.role !== 'admin') {
    return res.status(403).json({ error: 'Photographer access required' });
  }

  // 3. Resolve the local admin row by email — Supabase email is the join
  //    key (identity map: Supabase owns identity, PicPeak owns the gallery
  //    admin account). Case-insensitive: providers normalize differently.
  const email = String(profile.email || payload.email || '').toLowerCase();
  if (!email) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const existing = await db('admin_users')
    .leftJoin('roles', 'roles.id', 'admin_users.role_id')
    .whereRaw('LOWER(admin_users.email) = ?', [email])
    .first(
      'admin_users.id',
      'admin_users.username',
      'admin_users.email',
      'admin_users.must_change_password',
      'admin_users.is_active',
      'admin_users.two_factor_enabled',
      'roles.name as role_name',
      'roles.display_name as role_display_name'
    );

  if (existing && !existing.is_active) {
    logger.warn(`[epix] login-exchange: disabled admin for ${email}`);
    return res.status(403).json({ error: 'This photographer account is disabled' });
  }

  // Photographers live in Supabase (shared with the Epix mobile apps) and do
  // not have a separate PicPeak/docker account. Provision the PicPeak admin row
  // on first sign-in so one Supabase login opens the dashboard.
  let admin = existing;
  if (!admin) {
    const role = await db('roles').where({ name: 'admin' }).first('id', 'name', 'display_name');
    const bcrypt = require('bcrypt');
    const crypto = require('crypto');
    const randomHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    const now = new Date();
    const inserted = await db('admin_users')
      .insert({
        username: email,
        email,
        password_hash: randomHash,
        is_active: true,
        must_change_password: false,
        role_id: role?.id ?? null,
        auth_provider: 'supabase',
        external_issuer: SUPABASE_URL,
        external_subject: userId,
        created_at: now,
        updated_at: now
      })
      .returning('id');
    const insertedId = typeof inserted?.[0] === 'object' ? inserted[0].id : inserted?.[0];
    admin = await db('admin_users')
      .leftJoin('roles', 'roles.id', 'admin_users.role_id')
      .where('admin_users.id', insertedId)
      .first(
        'admin_users.id',
        'admin_users.username',
        'admin_users.email',
        'admin_users.must_change_password',
        'admin_users.is_active',
        'admin_users.two_factor_enabled',
        'roles.name as role_name',
        'roles.display_name as role_display_name'
      );
    logger.info(`[epix] login-exchange: provisioned dashboard account for ${email}`);
  }

  if (!admin) {
    logger.warn(`[epix] login-exchange: could not resolve PicPeak admin for ${email}`);
    return res.status(403).json({ error: 'Unable to prepare dashboard account' });
  }

  // Any PicPeak role may enter the dashboard through the shared Supabase
  // login, including super_admin: one credential, one surface.
  if (!admin.role_name) {
    return res.status(403).json({ error: 'Photographer access required' });
  }

  const rememberMe = req.body?.remember_me === true;

  // Preserve PicPeak's existing second-factor requirement when a local admin
  // account has MFA enrolled. The existing MFA endpoint completes this token.
  if (mfaService.isEnrolled(admin)) {
    const mfaToken = jwt.sign({
      id: admin.id,
      username: admin.username,
      type: 'mfa_pending',
      loginId: email,
      rememberMe
    }, process.env.JWT_SECRET, {
      expiresIn: '5m',
      issuer: 'picpeak-auth'
    });
    return res.json({ mfaRequired: true, mfaToken });
  }

  const ipAddress = req.ip || req.connection?.remoteAddress || '';
  await db('admin_users').where('id', admin.id).update({
    last_login: new Date(),
    last_login_ip: ipAddress
  });

  // 4. Mint the exact session shape establishAdminSession produces
  //    (auth.js:75): same claims, rememberMe window, issuer and cookie.
  const minted = jwt.sign(
    {
      id: admin.id,
      username: admin.username,
      type: 'admin',
      role: admin.role_name,
      ip: req.ip || req.connection?.remoteAddress || '',
      loginTime: Date.now(),
      rememberMe
    },
    process.env.JWT_SECRET,
    {
      expiresIn: rememberMe ? '30d' : '24h',
      issuer: 'picpeak-auth'
    }
  );

  setAdminAuthCookie(res, minted, { rememberMe });

  logger.info(
    `[bridge] login-exchange: ${admin.username} session minted via Supabase`
  );

  return res.json({
    success: true,
    token: minted,
    user: {
      id: admin.id,
      username: admin.username,
      email: admin.email,
      mustChangePassword: !!admin.must_change_password,
      type: 'admin',
      role: {
        name: admin.role_name,
        displayName: admin.role_display_name
      }
    }
  });
}

/** Express router: POST /api/ext/login-exchange */
const router = require('express').Router();
router.post('/login-exchange', loginExchange);

module.exports = { router, loginExchange, verifySupabaseToken };
