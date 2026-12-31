/**
 * Epix Supabase REST client.
 *
 * Raw fetch against PostgREST with the service-role key — same pattern as
 * src/ext/mirror.js. No @supabase/supabase-js dependency.
 *
 * All Epix backend routes go through this module so credentials, base URL
 * and error handling live in one place.
 */

const SUPABASE_URL = (
  process.env.PICPEAK_SUPABASE_URL
  || process.env.SUPABASE_URL
  || process.env.SUPABASE_URL_WEB
  || ''
).replace(/\/+$/, '');
const SERVICE_ROLE_KEY = process.env.PICPEAK_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.PICPEAK_SUPABASE_ANON_KEY
  || process.env.SUPABASE_ANON_KEY
  || process.env.SUPABASE_ANON_KEY_WEB;

/** True when both env vars are present. */
function isConfigured() {
  return Boolean(SUPABASE_URL && SERVICE_ROLE_KEY);
}

function isAuthConfigured() {
  return Boolean(SUPABASE_URL && ANON_KEY && SERVICE_ROLE_KEY);
}

/**
 * Validate an end-user access token with Supabase Auth.
 * The service-role key is never used to validate the bearer token.
 */
async function getAuthUser(accessToken) {
  if (!SUPABASE_URL || !ANON_KEY) {
    return { data: null, error: 'Supabase Auth is not configured', status: 503 };
  }

  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      return {
        data: null,
        error: response.status === 401 || response.status === 403
          ? 'Invalid or expired access token'
          : 'Supabase Auth is unavailable',
        status: response.status === 401 || response.status === 403 ? 401 : 503,
      };
    }

    const user = await response.json();
    if (!user || typeof user.id !== 'string') {
      return { data: null, error: 'Invalid Supabase Auth response', status: 503 };
    }

    return { data: user, error: null, status: response.status };
  } catch (err) {
    return { data: null, error: err.message || 'Supabase Auth is unavailable', status: 503 };
  }
}

/** Build a PostgREST URL for `table` with an optional query string. */
function restUrl(table, query = '') {
  const base = `${SUPABASE_URL}/rest/v1/${table}`;
  return query ? `${base}?${query}` : base;
}

/**
 * Low-level REST fetch. Returns `{ data, error, status }`.
 * Never throws — callers decide how to handle failures.
 */
async function restFetch(url, options = {}) {
  const headers = {
    apikey: SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
    ...options.headers,
  };

  try {
    const res = await fetch(url, { ...options, headers });
    const status = res.status;

    if (status === 204) return { data: null, error: null, status };

    let body;
    const text = await res.text();
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }

    if (!res.ok) {
      const message =
        (body && typeof body === 'object' && (body.message || body.error || body.hint)) ||
        `HTTP ${status}`;
      return { data: null, error: message, status };
    }

    return { data: body, error: null, status };
  } catch (err) {
    return { data: null, error: err.message || 'Network error', status: 0 };
  }
}

/** SELECT rows. `query` is a PostgREST query string (e.g. `id=eq.1&select=*`). */
async function select(table, query = 'select=*') {
  return restFetch(restUrl(table, query), { method: 'GET' });
}

/** INSERT one row. Returns inserted row(s) via `Prefer: return=representation`. */
async function insert(table, row) {
  return restFetch(restUrl(table), {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(row),
  });
}

/** INSERT many rows. */
async function insertMany(table, rows) {
  return restFetch(restUrl(table), {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(rows),
  });
}

/** UPDATE rows matching `query`. */
async function update(table, query, patch) {
  return restFetch(restUrl(table, query), {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(patch),
  });
}

/** DELETE rows matching `query`. */
async function remove(table, query) {
  return restFetch(restUrl(table, query), {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
}

/** Call a Postgres RPC function. */
async function rpc(fnName, params = {}) {
  return restFetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

/**
 * Upload a buffer to a Supabase Storage bucket using the service role.
 * Returns `{ data: { path, publicUrl }, error, status }`. The bucket must be
 * public for `publicUrl` to resolve without a signed URL.
 */
async function uploadObject(bucket, objectPath, buffer, contentType) {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return { data: null, error: 'Supabase Storage is not configured', status: 503 };
  }
  const cleanPath = String(objectPath || '').replace(/^\/+/, '');
  if (!bucket || !cleanPath) {
    return { data: null, error: 'Bucket and object path are required', status: 400 };
  }
  const encodedPath = cleanPath.split('/').map(encodeURIComponent).join('/');
  const uploadUrl = `${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`;
  try {
    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        'Content-Type': contentType || 'application/octet-stream',
        'x-upsert': 'false',
        'cache-control': 'public, max-age=31536000',
      },
      body: buffer,
    });
    const text = await res.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    if (!res.ok) {
      const message =
        (body && typeof body === 'object' && (body.message || body.error || body.hint)) ||
        `HTTP ${res.status}`;
      return { data: null, error: message, status: res.status };
    }
    return {
      data: {
        path: cleanPath,
        publicUrl: `${SUPABASE_URL}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodedPath}`,
      },
      error: null,
      status: res.status,
    };
  } catch (err) {
    return { data: null, error: err.message || 'Upload failed', status: 0 };
  }
}

module.exports = {
  isConfigured,
  isAuthConfigured,
  getAuthUser,
  restUrl,
  restFetch,
  select,
  insert,
  insertMany,
  update,
  remove,
  rpc,
  uploadObject,
  SUPABASE_URL,
};
