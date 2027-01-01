/// <reference lib="deno.ns" />
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const supabaseAnonKey =
  Deno.env.get("SUPABASE_ANON_KEY") ??
  Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
  "";
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const CLEAN_BUCKET = "client-photos";
const LEGACY_CLEAN_BUCKET = "photos-clean";
const PREVIEW_BUCKET = "client-previews";
const PREVIEW_MAX_EDGE = 1200;
const PREVIEW_QUALITY = 70;
const PREVIEW_VERSION = "1200q70-v1";
const SIGNED_URL_TTL_SECONDS = 3600;
const MAX_COVER_GALLERIES = 50;

const FONT_URLS = [
  "https://cdn.jsdelivr.net/fontsource/fonts/roboto@latest/latin-400-normal.ttf",
  "https://raw.githubusercontent.com/googlefonts/roboto/main/src/hinted/Roboto-Regular.ttf",
];

let cachedFont: Uint8Array | null = null;

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse({ error: message, code }, status);
}

async function loadFont(): Promise<Uint8Array> {
  if (cachedFont) return cachedFont;
  let lastError: unknown = null;
  for (const url of FONT_URLS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!response.ok) {
        lastError = new Error(`font fetch failed (${response.status})`);
        continue;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength < 1024) {
        lastError = new Error("font fetch returned empty body");
        continue;
      }
      cachedFont = bytes;
      return bytes;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("font unavailable");
}

type GalleryRecord = {
  id: string;
  owner_admin_id: string | null;
  client_id: string | null;
  name: string | null;
  is_paid: boolean | null;
  is_locked: boolean | null;
  price: number | null;
  cover_photo_url: string | null;
};

type PhotoRecord = {
  id: string;
  gallery_id?: string;
  photo_url: string | null;
  storage_path: string | null;
  optimized_photo_url?: string | null;
  file_name?: string | null;
  file_size?: number | null;
  mime_type?: string | null;
  width?: number | null;
  height?: number | null;
  is_watermarked?: boolean | null;
  upload_order?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
  uploaded_by?: string | null;
  upload_session_id?: string | null;
  checksum?: string | null;
};

function canViewClean(gallery: GalleryRecord): boolean {
  return gallery.is_paid === true && gallery.is_locked === false;
}

function stableHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function getStorageSourcePath(photo: PhotoRecord): string | null {
  const storagePath = typeof photo.storage_path === "string" ? photo.storage_path.trim() : "";
  if (storagePath) return storagePath;
  const photoUrl = typeof photo.photo_url === "string" ? photo.photo_url.trim() : "";
  if (photoUrl && !/^[a-z][a-z0-9+.-]*:/i.test(photoUrl)) return photoUrl;
  return null;
}

function getHttpSourceUrl(photo: PhotoRecord): string | null {
  const candidate =
    (typeof photo.storage_path === "string" && photo.storage_path.trim()) ||
    (typeof photo.photo_url === "string" && photo.photo_url.trim()) ||
    "";
  return /^https?:\/\//i.test(candidate) ? candidate : null;
}

async function getAuthorizedGallery(
  adminClient: ReturnType<typeof createClient>,
  userId: string,
  galleryId: string,
  select: string,
): Promise<GalleryRecord | null> {
  const { data: gallery, error } = await adminClient
    .from("galleries")
    .select(select)
    .eq("id", galleryId)
    .maybeSingle();
  if (error || !gallery) return null;

  const typedGallery = gallery as unknown as GalleryRecord;
  const { data: clientRow } = await adminClient
    .from("clients")
    .select("user_id")
    .eq("id", typedGallery.client_id)
    .maybeSingle();

  if (clientRow && (clientRow as { user_id?: string | null }).user_id === userId) {
    return typedGallery;
  }

  const { data: unlocked } = await adminClient
    .from("unlocked_galleries")
    .select("id")
    .eq("gallery_id", galleryId)
    .eq("user_id", userId)
    .maybeSingle();

  return unlocked ? typedGallery : null;
}

async function resolvePhotographerName(
  adminClient: ReturnType<typeof createClient>,
  ownerAdminId: string | null,
): Promise<string> {
  if (!ownerAdminId) return "Photographer";

  const { data: brandRows } = await adminClient
    .from("brand_settings")
    .select("brand_name, studio_name")
    .eq("admin_id", ownerAdminId)
    .limit(1);
  const brand = Array.isArray(brandRows) ? brandRows[0] : brandRows;

  const { data: profile } = await adminClient
    .from("user_profiles")
    .select("name")
    .eq("id", ownerAdminId)
    .maybeSingle();

  const raw =
    (brand as { brand_name?: string | null; studio_name?: string | null } | null)?.brand_name ||
    (brand as { studio_name?: string | null } | null)?.studio_name ||
    (profile as { name?: string | null } | null)?.name ||
    "Photographer";

  const cleaned = String(raw).replace(/\s+/g, " ").trim().slice(0, 48);
  return cleaned || "Photographer";
}

async function ensurePreviewBucket(adminClient: ReturnType<typeof createClient>): Promise<void> {
  try {
    const { data: buckets } = await adminClient.storage.listBuckets();
    const exists = (buckets ?? []).some((bucket: { name: string }) => bucket.name === PREVIEW_BUCKET);
    if (!exists) {
      await adminClient.storage.createBucket(PREVIEW_BUCKET, { public: false });
    }
  } catch (err) {
    console.warn("Preview bucket check failed:", err);
  }
}

async function downloadOriginalBytes(
  adminClient: ReturnType<typeof createClient>,
  photo: PhotoRecord,
): Promise<Uint8Array> {
  const sourcePath = getStorageSourcePath(photo);
  if (sourcePath) {
    for (const bucket of [CLEAN_BUCKET, LEGACY_CLEAN_BUCKET]) {
      const { data, error } = await adminClient.storage.from(bucket).download(sourcePath);
      if (!error && data) {
        return new Uint8Array(await data.arrayBuffer());
      }
    }
  }

  const httpUrl = getHttpSourceUrl(photo);
  if (httpUrl) {
    const parsed = new URL(httpUrl);
    const host = parsed.hostname.toLowerCase();
    const isPrivateHost =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.endsWith(".internal");
    if (parsed.protocol === "https:" && !isPrivateHost) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await fetch(httpUrl, { signal: controller.signal });
        if (response.ok) {
          const bytes = new Uint8Array(await response.arrayBuffer());
          if (bytes.byteLength > 0 && bytes.byteLength <= 25 * 1024 * 1024) {
            return bytes;
          }
        }
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw new Error("original_unavailable");
}

async function fitTextToWidth(
  font: Uint8Array,
  text: string,
  initialSize: number,
  color: number,
  maxWidth: number,
): Promise<{ image: Image; size: number }> {
  let size = Math.max(10, Math.floor(initialSize));
  let image = await Image.renderText(font, size, text, color);
  if (image.width > maxWidth && image.width > 0) {
    const scaled = Math.max(8, Math.floor(size * (maxWidth / image.width)));
    if (scaled < size) {
      size = scaled;
      image = await Image.renderText(font, size, text, color);
    }
  }
  return { image, size };
}

async function buildWatermarkedPreview(
  originalBytes: Uint8Array,
  photographerName: string,
): Promise<Uint8Array> {
  const font = await loadFont();
  let image = await Image.decode(originalBytes);
  const originalWidth = image.width;
  const originalHeight = image.height;
  if (!originalWidth || !originalHeight) throw new Error("invalid_image");

  if (originalWidth > PREVIEW_MAX_EDGE || originalHeight > PREVIEW_MAX_EDGE) {
    const scale = PREVIEW_MAX_EDGE / Math.max(originalWidth, originalHeight);
    const nextWidth = Math.max(1, Math.round(originalWidth * scale));
    const nextHeight = Math.max(1, Math.round(originalHeight * scale));
    image = image.resize(nextWidth, nextHeight);
  }

  const width = image.width;
  const height = image.height;
  const labelText = "UNPAID PREVIEW";
  const nameText = (photographerName || "Photographer").trim().slice(0, 48) || "Photographer";
  const white = Image.rgbaToColor(255, 255, 255, 142); // ~55% opacity
  const shadow = Image.rgbaToColor(0, 0, 0, 95);
  const maxTextWidth = Math.max(40, Math.floor(width * 0.84));

  const labelSize = Math.max(14, Math.min(34, Math.floor(width / 24)));
  const nameSize = Math.max(11, Math.min(24, Math.floor(width / 32)));
  const label = await fitTextToWidth(font, labelText, labelSize, white, maxTextWidth);
  const name = await fitTextToWidth(font, nameText, nameSize, white, maxTextWidth);
  const labelShadow = await Image.renderText(font, label.size, labelText, shadow);
  const nameShadow = await Image.renderText(font, name.size, nameText, shadow);

  const lineGap = Math.max(4, Math.round(label.image.height * 0.18));
  const tileWidth = Math.max(label.image.width, name.image.width);
  const tileHeight = label.image.height + lineGap + name.image.height;
  const gapX = Math.max(48, Math.floor(width * 0.12));
  const gapY = Math.max(48, Math.floor(height * 0.14));
  const stepX = Math.max(tileWidth + gapX, Math.floor(width / 2));
  const stepY = Math.max(tileHeight + gapY, Math.floor(height / 3));
  const margin = Math.max(8, Math.min(24, Math.floor(width * 0.02)));

  let rowIndex = 0;
  for (let y = margin; y + tileHeight <= height; y += stepY, rowIndex++) {
    const startX = rowIndex % 2 === 0 ? margin : margin + Math.floor(stepX / 2);
    for (let x = startX; x + tileWidth <= width; x += stepX) {
      image.composite(labelShadow, x + 2, y + 2);
      image.composite(nameShadow, x + 2, y + label.image.height + lineGap + 2);
      image.composite(label.image, x, y);
      image.composite(name.image, x, y + label.image.height + lineGap);
    }
  }

  let encoded = await image.encodeJPEG(PREVIEW_QUALITY);
  if (encoded.byteLength > 2 * 1024 * 1024) {
    encoded = await image.encodeJPEG(55);
  }
  return new Uint8Array(encoded);
}

async function getOrCreatePreviewUrl(
  adminClient: ReturnType<typeof createClient>,
  galleryId: string,
  photo: PhotoRecord,
  photographerName: string,
): Promise<string> {
  const sourcePath = getStorageSourcePath(photo) ?? getHttpSourceUrl(photo) ?? "";
  const hash = stableHash(
    `${sourcePath}|${photo.updated_at ?? ""}|${photographerName}|${PREVIEW_VERSION}`,
  );
  const safePhotoId = String(photo.id || "photo").replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `${safePhotoId}_${hash}_${PREVIEW_VERSION}.jpg`;
  const previewPath = `${galleryId}/${fileName}`;
  const previewBucket = adminClient.storage.from(PREVIEW_BUCKET);

  const { data: existing, error: listError } = await previewBucket.list(galleryId, {
    search: fileName,
    limit: 10,
  });
  const alreadyExists =
    !listError && Array.isArray(existing) && existing.some((item: { name?: string }) => item.name === fileName);

  if (!alreadyExists) {
    const originalBytes = await downloadOriginalBytes(adminClient, photo);
    const previewBytes = await buildWatermarkedPreview(originalBytes, photographerName);
    const { error: uploadError } = await previewBucket.upload(previewPath, previewBytes, {
      contentType: "image/jpeg",
      cacheControl: "3600",
      upsert: true,
    });
    if (uploadError) throw uploadError;
  }

  const { data: signed, error: signError } = await previewBucket.createSignedUrl(
    previewPath,
    SIGNED_URL_TTL_SECONDS,
  );
  if (signError || !signed?.signedUrl) {
    throw signError ?? new Error("preview_sign_failed");
  }
  return signed.signedUrl;
}

async function signCleanOriginalUrl(
  adminClient: ReturnType<typeof createClient>,
  photo: PhotoRecord,
): Promise<string> {
  const sourcePath = getStorageSourcePath(photo);
  if (sourcePath) {
    for (const bucket of [CLEAN_BUCKET, LEGACY_CLEAN_BUCKET]) {
      const { data, error } = await adminClient.storage
        .from(bucket)
        .createSignedUrl(sourcePath, SIGNED_URL_TTL_SECONDS);
      if (!error && data?.signedUrl) return data.signedUrl;
    }
  }
  const httpUrl = getHttpSourceUrl(photo);
  if (httpUrl) return httpUrl;
  return "";
}

function sanitizePhotoForClient(photo: PhotoRecord, url: string, variant: "clean" | "watermarked") {
  const thumbnailUrl =
    variant === "clean" && url
      ? `${url}${url.includes("?") ? "&" : "?"}width=400&quality=60`
      : url;
  return {
    id: photo.id,
    gallery_id: photo.gallery_id,
    file_name: photo.file_name ?? null,
    file_size: photo.file_size ?? null,
    mime_type: photo.mime_type ?? null,
    width: photo.width ?? null,
    height: photo.height ?? null,
    is_watermarked: variant === "watermarked",
    upload_order: photo.upload_order ?? 0,
    created_at: photo.created_at ?? null,
    updated_at: photo.updated_at ?? null,
    checksum: photo.checksum ?? null,
    uploaded_by: photo.uploaded_by ?? null,
    upload_session_id: photo.upload_session_id ?? null,
    photo_url: variant === "clean" ? (photo.photo_url ?? null) : null,
    storage_path: null,
    optimized_photo_url: null,
    url,
    thumbnailUrl,
    variant,
  };
}

const GALLERY_SELECT =
  "id, owner_admin_id, client_id, name, is_paid, is_locked, price, cover_photo_url";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return errorResponse(405, "METHOD_NOT_ALLOWED", "Method not allowed");
  }
  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
    return errorResponse(500, "SERVER_MISCONFIGURED", "Server configuration is incomplete");
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader) {
      return errorResponse(401, "UNAUTHORIZED", "Unauthorized");
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    const user = userData?.user;
    if (userError || !user) {
      return errorResponse(401, "UNAUTHORIZED", "Unauthorized");
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return errorResponse(400, "INVALID_JSON", "Invalid JSON body");
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const action = typeof body.action === "string" ? body.action : "photos";

    if (action === "covers") {
      const rawIds = body.gallery_ids;
      if (!Array.isArray(rawIds)) {
        return errorResponse(400, "MISSING_GALLERY_IDS", "gallery_ids is required");
      }
      const galleryIds = Array.from(
        new Set(rawIds.filter((id): id is string => typeof id === "string" && id.length > 0)),
      ).slice(0, MAX_COVER_GALLERIES);

      const covers: Record<string, { url: string; variant: "clean" | "watermarked" }> = {};
      for (const galleryId of galleryIds) {
        const gallery = await getAuthorizedGallery(adminClient, user.id, galleryId, GALLERY_SELECT);
        if (!gallery) continue;

        const clean = canViewClean(gallery);
        const variant: "clean" | "watermarked" = clean ? "clean" : "watermarked";

        const { data: firstPhotoRows, error: photoError } = await adminClient
          .from("gallery_photos")
          .select("id, gallery_id, photo_url, storage_path, optimized_photo_url, updated_at, created_at, upload_order")
          .eq("gallery_id", galleryId)
          .order("upload_order", { ascending: true })
          .order("created_at", { ascending: false })
          .limit(1);
        if (photoError) {
          console.warn("Cover photo query failed:", photoError.message);
        }

        let coverPhoto = (Array.isArray(firstPhotoRows) ? firstPhotoRows[0] : null) as PhotoRecord | null;
        if (!coverPhoto && gallery.cover_photo_url) {
          coverPhoto = {
            id: "cover",
            gallery_id: galleryId,
            photo_url: gallery.cover_photo_url,
            storage_path: null,
            updated_at: null,
          };
        }
        if (!coverPhoto) continue;

        try {
          let url = "";
          if (clean) {
            url = await signCleanOriginalUrl(adminClient, coverPhoto);
          } else {
            await ensurePreviewBucket(adminClient);
            const photographerName = await resolvePhotographerName(adminClient, gallery.owner_admin_id);
            url = await getOrCreatePreviewUrl(adminClient, galleryId, coverPhoto, photographerName);
          }
          if (url) covers[galleryId] = { url, variant };
        } catch (err) {
          console.error("Cover resolution failed for gallery", galleryId, err);
        }
      }

      return jsonResponse({ covers });
    }

    if (action === "download") {
      const photoId = typeof body.photo_id === "string" ? body.photo_id : "";
      if (!photoId) {
        return errorResponse(400, "MISSING_PHOTO_ID", "photo_id is required");
      }

      const { data: photoRow, error: photoLookupError } = await adminClient
        .from("gallery_photos")
        .select(
          "id, gallery_id, photo_url, storage_path, optimized_photo_url, file_name, file_size, mime_type, width, height, upload_order, created_at, updated_at",
        )
        .eq("id", photoId)
        .maybeSingle();
      if (photoLookupError || !photoRow) {
        return errorResponse(404, "PHOTO_NOT_FOUND", "Photo not found");
      }
      const photo = photoRow as unknown as PhotoRecord;
      const gallery = await getAuthorizedGallery(adminClient, user.id, photo.gallery_id ?? "", GALLERY_SELECT);
      if (!gallery) {
        return errorResponse(403, "GALLERY_FORBIDDEN", "You do not have access to this gallery");
      }
      if (!canViewClean(gallery)) {
        return errorResponse(403, "UNPAID_PREVIEW", "Pay to unlock clean downloads");
      }

      const { data: ownerProfile } = await adminClient
        .from("user_profiles")
        .select("allow_original_download")
        .eq("id", gallery.owner_admin_id)
        .maybeSingle();
      const allowOriginal = !!(ownerProfile as { allow_original_download?: boolean | null } | null)
        ?.allow_original_download;
      const candidates: string[] = [];
      if (allowOriginal) {
        const original = getStorageSourcePath(photo);
        if (original) candidates.push(original);
      } else {
        if (typeof photo.optimized_photo_url === "string" && photo.optimized_photo_url.trim()) {
          candidates.push(photo.optimized_photo_url.trim());
        }
        const original = getStorageSourcePath(photo);
        if (original && !candidates.includes(original)) candidates.push(original);
      }

      let signedUrl = "";
      for (const candidate of candidates) {
        for (const bucket of [CLEAN_BUCKET, LEGACY_CLEAN_BUCKET]) {
          const { data, error } = await adminClient.storage
            .from(bucket)
            .createSignedUrl(candidate, SIGNED_URL_TTL_SECONDS);
          if (!error && data?.signedUrl) {
            signedUrl = data.signedUrl;
            break;
          }
        }
        if (signedUrl) break;
      }
      if (!signedUrl) {
        const httpUrl = getHttpSourceUrl(photo);
        if (httpUrl) signedUrl = httpUrl;
      }
      if (!signedUrl) {
        return errorResponse(404, "FILE_NOT_FOUND", "Photo file is not available for download");
      }

      return jsonResponse({
        success: true,
        url: signedUrl,
        file_name: photo.file_name ?? null,
        file_size: photo.file_size ?? null,
        mime_type: photo.mime_type ?? null,
        is_original: allowOriginal,
      });
    }

    const galleryId = typeof body.gallery_id === "string" ? body.gallery_id : "";
    if (!galleryId) {
      return errorResponse(400, "MISSING_GALLERY_ID", "gallery_id is required");
    }

    const gallery = await getAuthorizedGallery(adminClient, user.id, galleryId, GALLERY_SELECT);
    if (!gallery) {
      return errorResponse(403, "GALLERY_FORBIDDEN", "You do not have access to this gallery");
    }

    const clean = canViewClean(gallery);
    const variant: "clean" | "watermarked" = clean ? "clean" : "watermarked";
    const photographerName = clean
      ? ""
      : await resolvePhotographerName(adminClient, gallery.owner_admin_id);

    let photoQuery = adminClient
      .from("gallery_photos")
      .select(
        "id, gallery_id, photo_url, storage_path, optimized_photo_url, file_name, file_size, mime_type, width, height, is_watermarked, upload_order, created_at, updated_at, checksum, uploaded_by, upload_session_id",
      )
      .eq("gallery_id", galleryId)
      .order("upload_order", { ascending: true })
      .order("created_at", { ascending: false });

    const requestedPhotoId = typeof body.photo_id === "string" ? body.photo_id : "";
    if (requestedPhotoId) {
      photoQuery = photoQuery.eq("id", requestedPhotoId);
    }

    const { data: photoRows, error: photoError } = await photoQuery;
    if (photoError) {
      return errorResponse(500, "PHOTOS_QUERY_FAILED", "Failed to load gallery photos");
    }

    const photos = (photoRows ?? []) as unknown as PhotoRecord[];
    if (!clean) {
      await ensurePreviewBucket(adminClient);
    }

    const results = [];
    for (const photo of photos) {
      try {
        let url = "";
        if (clean) {
          url = await signCleanOriginalUrl(adminClient, photo);
        } else {
          url = await getOrCreatePreviewUrl(adminClient, galleryId, photo, photographerName);
        }
        results.push(sanitizePhotoForClient(photo, url, variant));
      } catch (err) {
        console.error("Photo resolution failed", photo.id, err);
        // Fail closed: never fall back to a clean/original URL for an unpaid gallery.
        results.push({
          ...sanitizePhotoForClient(photo, "", variant),
          preview_error: clean ? "clean_unavailable" : "preview_unavailable",
        });
      }
    }

    return jsonResponse({
      gallery_id: gallery.id,
      gallery_name: gallery.name,
      variant,
      is_paid: gallery.is_paid === true,
      is_locked: gallery.is_locked === true,
      photos: results,
    });
  } catch (error) {
    console.error("client_gallery_photos error:", error);
    return errorResponse(500, "INTERNAL_ERROR", "Unable to load gallery photos");
  }
});
