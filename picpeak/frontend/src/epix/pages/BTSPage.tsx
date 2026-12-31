import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EpixPage } from '../components/EpixPage';
import { epixBts } from '../lib/api';
import {
  AlertCircle,
  Calendar,
  Clock,
  Eye,
  Film,
  Heart,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  MousePointerClick,
  Pencil,
  Play,
  Plus,
  Search,
  Send,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UploadCloud,
  Video,
  X,
} from 'lucide-react';

type BtsPost = {
  id: string;
  title: string | null;
  caption: string | null;
  media_url: string;
  media_type: 'image' | 'video';
  category: string | null;
  shoot_type: string | null;
  visibility: string | null;
  is_active: boolean;
  expires_at: string | null;
  scheduled_for: string | null;
  views_count: number;
  likes_count: number;
  clicks_count: number;
  comments_count: number;
  shares_count: number;
  created_at: string;
};

type Announcement = {
  id: string;
  title: string;
  description: string | null;
  content: string | null;
  media_url: string | null;
  image_url: string | null;
  media_type: 'image' | 'video' | null;
  tag: string | null;
  cta: string | null;
  category: string | null;
  visibility: string | null;
  is_active: boolean;
  is_published: boolean | null;
  expires_at: string | null;
  scheduled_for: string | null;
  created_at: string;
};

type Tab = 'posts' | 'announcements';
type DetailKind = 'post' | 'announcement';

type MediaValue = {
  url: string;
  media_type: 'image' | 'video';
  name?: string;
  size?: number;
} | null;

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB
const ACCEPTED_MEDIA =
  'image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime,video/x-m4v';
const IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
const VIDEO_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v']);
const CATEGORY_SUGGESTIONS = [
  'Wedding',
  'Portrait',
  'Fashion',
  'Event',
  'Product',
  'Behind the Scenes',
  'Studio',
  'Outdoor',
];

const inputCls =
  'w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 transition focus:border-accent-dark/50 focus:outline-none focus:ring-2 focus:ring-accent-dark/25 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100';

function validateMediaFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  if (!IMAGE_MIME.has(mime) && !VIDEO_MIME.has(mime)) {
    return 'Unsupported file type. Choose an image (JPG, PNG, WebP, GIF, AVIF) or video (MP4, WebM, MOV).';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'That file is too large. Maximum size is 100 MB.';
  }
  return null;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '—';
  }
}

function toLocalInput(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 16) : '';
}

function toIso(local: string): string | null {
  return local ? new Date(local).toISOString() : null;
}

function statusMeta(isActive: boolean, expiresAt?: string | null, scheduledFor?: string | null) {
  const now = Date.now();
  if (!isActive) return { label: 'Hidden', cls: 'bg-neutral-800/75 text-white ring-neutral-900/10' };
  if (scheduledFor && new Date(scheduledFor).getTime() > now) {
    return { label: 'Scheduled', cls: 'bg-sky-500/95 text-white ring-sky-600/20' };
  }
  if (expiresAt && new Date(expiresAt).getTime() < now) {
    return { label: 'Expired', cls: 'bg-amber-500/95 text-white ring-amber-600/20' };
  }
  return { label: 'Live', cls: 'bg-emerald-500/95 text-white ring-emerald-600/20' };
}

// ── Shared bits ───────────────────────────────────────────────────────────

const FieldLabel: React.FC<{ children: React.ReactNode; optional?: boolean }> = ({ children, optional }) => (
  <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
    {children}
    {optional && (
      <span className="font-medium normal-case tracking-normal text-neutral-400">(optional)</span>
    )}
  </label>
);

const ErrorBanner: React.FC<{ message: string }> = ({ message }) => (
  <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-300">
    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
    <span>{message}</span>
  </p>
);

const StatusPill: React.FC<{ label: string; className?: string }> = ({ label, className }) => (
  <span
    className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide shadow-sm ring-1 ring-inset ${className || ''}`}
  >
    {label}
  </span>
);

// ── Media uploader (drag & drop + browse) ────────────────────────────────

const MediaUploader: React.FC<{
  value: MediaValue;
  onChange: (value: MediaValue) => void;
  kind: 'post' | 'announcement';
  optional?: boolean;
  compact?: boolean;
  onUploadingChange?: (busy: boolean) => void;
}> = ({ value, onChange, kind, optional, compact, onUploadingChange }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const openPicker = () => {
    if (uploading) return;
    setError('');
    inputRef.current?.click();
  };

  const handleFiles = async (files: FileList | File[] | null) => {
    const file = files && files.length > 0 ? files[0] : null;
    if (!file) return;
    setError('');
    const invalid = validateMediaFile(file);
    if (invalid) {
      setError(invalid);
      return;
    }
    setUploading(true);
    onUploadingChange?.(true);
    try {
      const uploaded = await epixBts.uploadMedia(file, kind);
      onChange({
        url: uploaded.url,
        media_type: uploaded.media_type,
        name: file.name,
        size: file.size,
      });
    } catch (e: any) {
      setError(e?.response?.data?.error || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const onDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth.current += 1;
    if (!uploading) setDragging(true);
  };

  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  };

  const onDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth.current = 0;
    setDragging(false);
    if (uploading) return;
    handleFiles(e.dataTransfer?.files || null);
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_MEDIA}
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {value && !uploading ? (
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-neutral-950 dark:border-neutral-700">
          <div className={`relative ${compact ? 'max-h-52' : 'max-h-80'} flex items-center justify-center bg-neutral-950`}>
            {value.media_type === 'image' ? (
              <img
                src={value.url}
                alt="Selected media preview"
                className={`w-full object-contain ${compact ? 'max-h-52' : 'max-h-80'}`}
              />
            ) : (
              <video
                src={value.url}
                controls
                playsInline
                className={`w-full bg-black object-contain ${compact ? 'max-h-52' : 'max-h-80'}`}
              />
            )}
            <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
              {value.media_type === 'image' ? (
                <ImageIcon className="h-3.5 w-3.5" />
              ) : (
                <Video className="h-3.5 w-3.5" />
              )}
              {value.media_type === 'image' ? 'Image' : 'Video'}
            </div>
            <div className="absolute right-3 top-3 flex items-center gap-1.5">
              <button
                type="button"
                onClick={openPicker}
                className="inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm transition hover:bg-black/80"
              >
                <Upload className="h-3 w-3" /> Replace
              </button>
              <button
                type="button"
                onClick={() => { setError(''); onChange(null); }}
                aria-label="Remove media"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition hover:bg-red-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 bg-white px-3.5 py-2.5 dark:bg-neutral-900">
            <p className="truncate text-xs font-medium text-neutral-600 dark:text-neutral-300">
              {value.name || value.url.split('/').pop() || 'Uploaded media'}
            </p>
            {value.size ? (
              <span className="shrink-0 text-[11px] text-neutral-400">{formatBytes(value.size)}</span>
            ) : null}
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload media"
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragEnter={onDragEnter}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 text-center transition-all ${
            compact ? 'py-6' : 'py-9'
          } ${
            dragging
              ? 'border-accent-dark bg-accent-dark/10 ring-4 ring-accent-dark/10'
              : 'border-neutral-300 bg-neutral-50/80 hover:border-accent-dark/60 hover:bg-accent-dark/5 dark:border-neutral-700 dark:bg-neutral-800/40'
          } ${uploading ? 'pointer-events-none opacity-90' : ''}`}
        >
          <span
            className={`mb-3 flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
              dragging
                ? 'bg-accent-dark text-white'
                : 'bg-white text-accent-dark shadow-sm ring-1 ring-neutral-200 dark:bg-neutral-900 dark:ring-neutral-700'
            }`}
          >
            {uploading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <UploadCloud className="h-5 w-5" />
            )}
          </span>
          <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-100">
            {uploading
              ? 'Uploading media…'
              : dragging
                ? 'Drop to upload'
                : optional
                  ? 'Drag & drop a cover image or video'
                  : 'Drag & drop your image or video'}
          </p>
          {!uploading && (
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              or{' '}
              <span className="font-semibold text-accent-dark underline decoration-dotted underline-offset-2">
                browse files
              </span>
            </p>
          )}
          <p className="mt-3 text-[11px] text-neutral-400">
            JPG, PNG, WebP, GIF, AVIF, MP4, WebM, MOV · up to 100 MB
          </p>
        </div>
      )}

      {error && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
          <AlertCircle className="h-3.5 w-3.5" /> {error}
        </p>
      )}
    </div>
  );
};

// ── Main page ─────────────────────────────────────────────────────────────

const BTSPage: React.FC = () => {
  const [tab, setTab] = useState<Tab>('posts');
  const [posts, setPosts] = useState<BtsPost[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [composing, setComposing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  // Post composer
  const [postTitle, setPostTitle] = useState('');
  const [postCaption, setPostCaption] = useState('');
  const [postMedia, setPostMedia] = useState<MediaValue>(null);
  const [postCategory, setPostCategory] = useState('');
  const [postUploading, setPostUploading] = useState(false);

  // Announcement composer
  const [annTitle, setAnnTitle] = useState('');
  const [annDescription, setAnnDescription] = useState('');
  const [annTag, setAnnTag] = useState('');
  const [annCta, setAnnCta] = useState('');
  const [annMedia, setAnnMedia] = useState<MediaValue>(null);
  const [annUploading, setAnnUploading] = useState(false);

  // Moderation detail
  const [detail, setDetail] = useState<{ kind: DetailKind; id: string } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSaving, setDetailSaving] = useState(false);
  const [detailUploading, setDetailUploading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [dDraft, setDDraft] = useState({
    title: '',
    caption: '',
    description: '',
    category: '',
    visibility: 'global',
    is_active: true,
    expires_at: '',
    scheduled_for: '',
    media_url: null as string | null,
    media_type: null as 'image' | 'video' | null,
  });

  const load = useCallback(async () => {
    try {
      const [p, a] = await Promise.all([epixBts.posts(), epixBts.announcements()]);
      setPosts(p.posts || []);
      setAnnouncements(a.announcements || []);
    } catch { /* keep previous data */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const closeComposer = useCallback(() => {
    if (saving || postUploading || annUploading) return;
    setComposing(false);
    setError('');
  }, [saving, postUploading, annUploading]);

  const closeDetail = useCallback(() => {
    if (detailSaving) return;
    setDetail(null);
    setDetailError('');
  }, [detailSaving]);

  useEffect(() => {
    if (!composing && !detail) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (detail) closeDetail();
      else closeComposer();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [composing, detail, closeComposer, closeDetail]);

  const openComposer = () => {
    setError('');
    setComposing(true);
  };

  const openDetail = async (kind: DetailKind, id: string) => {
    setDetail({ kind, id });
    setDetailError('');
    setDetailLoading(true);
    try {
      const res = kind === 'post' ? await epixBts.post(id) : await epixBts.announcement(id);
      const row = kind === 'post' ? res.post : res.announcement;
      setDDraft({
        title: row.title || '',
        caption: row.caption || row.description || '',
        description: row.description || '',
        category: row.category || '',
        visibility: row.visibility || 'global',
        is_active: Boolean(row.is_active),
        expires_at: toLocalInput(row.expires_at),
        scheduled_for: toLocalInput(row.scheduled_for),
        media_url: row.media_url || row.image_url || null,
        media_type: row.media_type === 'video' ? 'video' : (row.media_url || row.image_url ? 'image' : null),
      });
    } catch (e: any) {
      setDetailError(e?.response?.data?.error || 'Failed to load this item');
    }
    setDetailLoading(false);
  };

  const saveDetail = async () => {
    if (!detail) return;
    if (detail.kind === 'post' && !dDraft.media_url) {
      setDetailError('A photo or video is required for a BTS post.');
      return;
    }
    setDetailSaving(true);
    setDetailError('');
    try {
      const payload: Record<string, unknown> = {
        title: dDraft.title.trim() || null,
        category: dDraft.category.trim() || null,
        visibility: dDraft.visibility,
        is_active: dDraft.is_active,
        expires_at: toIso(dDraft.expires_at),
        scheduled_for: toIso(dDraft.scheduled_for),
      };
      if (detail.kind === 'post') {
        payload.caption = dDraft.caption.trim() || null;
        payload.media_url = dDraft.media_url;
        payload.media_type = dDraft.media_type || 'image';
        await epixBts.updatePost(detail.id, payload);
      } else {
        payload.description = dDraft.caption.trim() || null;
        payload.is_published = dDraft.is_active;
        payload.media_url = dDraft.media_url || null;
        payload.media_type = dDraft.media_url ? (dDraft.media_type || 'image') : null;
        payload.image_url = dDraft.media_url && (dDraft.media_type || 'image') === 'image' ? dDraft.media_url : null;
        await epixBts.updateAnnouncement(detail.id, payload);
      }
      await load();
      setDetail(null);
    } catch (e: any) {
      setDetailError(e?.response?.data?.error || 'Failed to save changes');
    }
    setDetailSaving(false);
  };

  const deleteDetail = async () => {
    if (!detail) return;
    if (!window.confirm('Delete this item permanently? This cannot be undone.')) return;
    setDetailSaving(true);
    setDetailError('');
    try {
      if (detail.kind === 'post') await epixBts.removePost(detail.id);
      else await epixBts.removeAnnouncement(detail.id);
      await load();
      setDetail(null);
    } catch (e: any) {
      setDetailError(e?.response?.data?.error || 'Failed to delete');
    }
    setDetailSaving(false);
  };

  const submitPost = async () => {
    if (!postMedia) { setError('Add a photo or video for your post.'); return; }
    setSaving(true);
    setError('');
    try {
      await epixBts.createPost({
        title: postTitle.trim() || null,
        caption: postCaption.trim() || null,
        media_url: postMedia.url,
        media_type: postMedia.media_type,
        category: postCategory.trim() || null,
        is_active: true,
      });
      setPostTitle('');
      setPostCaption('');
      setPostMedia(null);
      setPostCategory('');
      setComposing(false);
      load();
    } catch (e: any) {
      setError(e?.response?.data?.error || 'Failed to create post');
    }
    setSaving(false);
  };

  const submitAnnouncement = async () => {
    if (!annTitle.trim()) { setError('Title is required.'); return; }
    setSaving(true);
    setError('');
    try {
      await epixBts.createAnnouncement({
        title: annTitle.trim(),
        description: annDescription.trim() || null,
        tag: annTag.trim() || null,
        cta: annCta.trim() || null,
        is_active: true,
        is_published: true,
        media_url: annMedia?.url || null,
        media_type: annMedia?.media_type || null,
        image_url: annMedia && annMedia.media_type === 'image' ? annMedia.url : null,
      });
      setAnnTitle('');
      setAnnDescription('');
      setAnnTag('');
      setAnnCta('');
      setAnnMedia(null);
      setComposing(false);
      load();
    } catch (e: any) {
      setError(e?.response?.data?.error || 'Failed to create announcement');
    }
    setSaving(false);
  };

  const stats = useMemo(() => ({
    posts: posts.length,
    views: posts.reduce((sum, p) => sum + (Number(p.views_count) || 0), 0),
    likes: posts.reduce((sum, p) => sum + (Number(p.likes_count) || 0), 0),
    activeAnnouncements: announcements.filter((a) => a.is_active).length,
  }), [posts, announcements]);

  const filteredPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter((p) =>
      [p.title, p.caption, p.category].some((v) => (v || '').toLowerCase().includes(q))
    );
  }, [posts, query]);

  const filteredAnnouncements = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return announcements;
    return announcements.filter((a) =>
      [a.title, a.description, a.tag, a.cta, a.category].some((v) => (v || '').toLowerCase().includes(q))
    );
  }, [announcements, query]);

  const statCards = [
    { label: 'BTS posts', value: stats.posts, icon: <Film className="h-5 w-5" />, tone: 'bg-accent-dark/10 text-accent-dark' },
    { label: 'Total views', value: stats.views, icon: <Eye className="h-5 w-5" />, tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
    { label: 'Total likes', value: stats.likes, icon: <Heart className="h-5 w-5" />, tone: 'bg-rose-500/10 text-rose-600 dark:text-rose-400' },
    { label: 'Live announcements', value: stats.activeAnnouncements, icon: <Megaphone className="h-5 w-5" />, tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
  ];

  const detailPost = detail?.kind === 'post' ? posts.find((p) => p.id === detail.id) : undefined;
  const detailAnnouncement = detail?.kind === 'announcement' ? announcements.find((a) => a.id === detail.id) : undefined;

  return (
    <EpixPage
      title="BTS & Announcements"
      subtitle="Share behind-the-scenes moments and keep your clients in the loop"
      actions={
        <button
          type="button"
          onClick={openComposer}
          className="inline-flex items-center gap-2 rounded-xl bg-accent-dark px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          {tab === 'posts' ? 'New Post' : 'New Announcement'}
        </button>
      }
    >
      {/* Overview stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="flex items-center gap-3 rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
          >
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.tone}`}>
              {card.icon}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                {card.label}
              </p>
              <p className="text-xl font-bold leading-tight text-neutral-900 dark:text-neutral-100">
                {card.value.toLocaleString()}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs + search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-fit rounded-xl bg-neutral-100 p-1 dark:bg-neutral-800">
          {([
            { key: 'posts', label: 'BTS Posts', icon: <Film className="h-4 w-4" />, count: posts.length },
            { key: 'announcements', label: 'Announcements', icon: <Megaphone className="h-4 w-4" />, count: announcements.length },
          ] as const).map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => { setTab(t.key); setQuery(''); }}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-all ${
                  active
                    ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-900 dark:text-neutral-100'
                    : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                }`}
              >
                {t.icon}
                {t.label}
                <span
                  className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active
                      ? 'bg-accent-dark/10 text-accent-dark'
                      : 'bg-neutral-200 text-neutral-500 dark:bg-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === 'posts' ? 'Search posts…' : 'Search announcements…'}
            className="w-full rounded-xl border border-neutral-200 bg-white py-2 pl-9 pr-3 text-sm text-neutral-800 placeholder-neutral-400 transition focus:border-accent-dark/50 focus:outline-none focus:ring-2 focus:ring-accent-dark/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
          />
        </div>
      </div>

      {/* Feed */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-neutral-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : tab === 'posts' ? (
        filteredPosts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-neutral-50/60 px-6 py-16 text-center dark:border-neutral-700 dark:bg-neutral-900/40">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-dark/10 text-accent-dark">
              <Film className="h-6 w-6" />
            </span>
            <p className="mt-4 text-base font-semibold text-neutral-800 dark:text-neutral-100">
              {posts.length === 0 ? 'No BTS posts yet' : 'No posts match your search'}
            </p>
            <p className="mt-1 max-w-sm text-sm text-neutral-500 dark:text-neutral-400">
              {posts.length === 0
                ? 'Share your first behind-the-scenes moment with the people who matter most.'
                : 'Try a different keyword or clear the search.'}
            </p>
            {posts.length === 0 && (
              <button
                type="button"
                onClick={openComposer}
                className="mt-5 inline-flex items-center gap-1.5 rounded-xl border border-accent-dark/30 bg-white px-3.5 py-2 text-sm font-semibold text-accent-dark transition hover:bg-accent-dark/5 dark:bg-neutral-900"
              >
                <Plus className="h-4 w-4" /> Create your first post
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredPosts.map((p) => {
              const st = statusMeta(p.is_active, p.expires_at, p.scheduled_for);
              return (
                <article
                  key={p.id}
                  onClick={() => openDetail('post', p.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') openDetail('post', p.id); }}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:border-accent-dark/30 hover:shadow-lg dark:border-neutral-800 dark:bg-neutral-900"
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-neutral-100 dark:bg-neutral-800">
                    {p.media_type === 'image' ? (
                      <img
                        src={p.media_url}
                        alt={p.title || 'BTS post'}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                      />
                    ) : (
                      <>
                        <video
                          src={p.media_url}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-neutral-900 shadow-lg transition-transform group-hover:scale-110">
                            <Play className="ml-0.5 h-5 w-5 fill-current" />
                          </span>
                        </span>
                      </>
                    )}
                    <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                      {p.category && (
                        <span className="rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                          {p.category}
                        </span>
                      )}
                    </div>
                    <div className="absolute right-2.5 top-2.5">
                      <StatusPill label={st.label} className={st.cls} />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-1 text-[15px] font-bold text-neutral-900 dark:text-neutral-100">
                        {p.title || 'Untitled post'}
                      </h3>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-neutral-400 opacity-0 transition-opacity group-hover:opacity-100">
                        <Pencil className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    {p.caption && (
                      <p className="mt-1 line-clamp-2 text-sm text-neutral-500 dark:text-neutral-400">
                        {p.caption}
                      </p>
                    )}
                    <div className="mt-auto flex items-center gap-3 pt-3 text-xs text-neutral-500 dark:text-neutral-400">
                      <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> {p.views_count || 0}</span>
                      <span className="flex items-center gap-1"><Heart className="h-3.5 w-3.5" /> {p.likes_count || 0}</span>
                      <span className="flex items-center gap-1"><MousePointerClick className="h-3.5 w-3.5" /> {p.clicks_count || 0}</span>
                      <span className="ml-auto flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" /> {formatDate(p.created_at)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : filteredAnnouncements.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-neutral-50/60 px-6 py-16 text-center dark:border-neutral-700 dark:bg-neutral-900/40">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-dark/10 text-accent-dark">
            <Megaphone className="h-6 w-6" />
          </span>
          <p className="mt-4 text-base font-semibold text-neutral-800 dark:text-neutral-100">
            {announcements.length === 0 ? 'No announcements yet' : 'No announcements match your search'}
          </p>
          <p className="mt-1 max-w-sm text-sm text-neutral-500 dark:text-neutral-400">
            {announcements.length === 0
              ? 'Publish an announcement to keep clients up to date with promos, news and updates.'
              : 'Try a different keyword or clear the search.'}
          </p>
          {announcements.length === 0 && (
            <button
              type="button"
              onClick={openComposer}
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl border border-accent-dark/30 bg-white px-3.5 py-2 text-sm font-semibold text-accent-dark transition hover:bg-accent-dark/5 dark:bg-neutral-900"
            >
              <Plus className="h-4 w-4" /> Create an announcement
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredAnnouncements.map((a) => {
            const st = statusMeta(a.is_active, a.expires_at, a.scheduled_for);
            const mediaUrl = a.media_url || a.image_url || null;
            const mediaType = a.media_type || (mediaUrl ? 'image' : null);
            return (
              <article
                key={a.id}
                onClick={() => openDetail('announcement', a.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter') openDetail('announcement', a.id); }}
                className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:border-accent-dark/30 hover:shadow-lg dark:border-neutral-800 dark:bg-neutral-900 sm:flex-row"
              >
                {mediaUrl && (
                  <div className="relative h-40 w-full shrink-0 overflow-hidden bg-neutral-100 dark:bg-neutral-800 sm:h-auto sm:w-48">
                    {mediaType === 'video' ? (
                      <>
                        <video src={mediaUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-neutral-900 shadow">
                            <Play className="ml-0.5 h-4 w-4 fill-current" />
                          </span>
                        </span>
                      </>
                    ) : (
                      <img
                        src={mediaUrl}
                        alt={a.title || 'Announcement'}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                      />
                    )}
                  </div>
                )}
                <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-dark/10 text-accent-dark">
                      <Megaphone className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-[15px] font-bold text-neutral-900 dark:text-neutral-100">
                          {a.title}
                        </h3>
                        <StatusPill label={st.label} className={st.cls} />
                      </div>
                      {a.description && (
                        <p className="mt-1.5 line-clamp-2 text-sm text-neutral-500 dark:text-neutral-400">
                          {a.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-2 pt-1">
                    {a.tag && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent-dark/10 px-2.5 py-1 text-[11px] font-semibold text-accent-dark">
                        <Tag className="h-3 w-3" /> {a.tag}
                      </span>
                    )}
                    {a.cta && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-accent-dark/30 px-2.5 py-1 text-[11px] font-semibold text-accent-dark">
                        {a.cta}
                      </span>
                    )}
                    <span className="ml-auto flex items-center gap-1 text-xs text-neutral-400">
                      <Calendar className="h-3.5 w-3.5" /> {formatDate(a.created_at)}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ── Composer modal ─────────────────────────────────────────────── */}
      {composing && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={closeComposer}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl dark:bg-neutral-900 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-dark/10 text-accent-dark">
                  {tab === 'posts' ? <Film className="h-5 w-5" /> : <Megaphone className="h-5 w-5" />}
                </span>
                <div>
                  <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                    {tab === 'posts' ? 'New BTS post' : 'New announcement'}
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {tab === 'posts'
                      ? 'Upload a photo or video and tell the story behind it.'
                      : 'Share news, promos or updates with your clients.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeComposer}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {error && <ErrorBanner message={error} />}

              {tab === 'posts' ? (
                <>
                  <div>
                    <FieldLabel>Media</FieldLabel>
                    <MediaUploader
                      value={postMedia}
                      onChange={setPostMedia}
                      kind="post"
                      onUploadingChange={setPostUploading}
                    />
                  </div>
                  <div>
                    <FieldLabel optional>Title</FieldLabel>
                    <input
                      value={postTitle}
                      onChange={(e) => setPostTitle(e.target.value)}
                      placeholder="e.g. Golden hour behind the scenes"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel optional>Caption</FieldLabel>
                    <textarea
                      value={postCaption}
                      onChange={(e) => setPostCaption(e.target.value)}
                      placeholder="Add a short caption for this moment…"
                      rows={3}
                      className={`${inputCls} resize-y`}
                    />
                  </div>
                  <div>
                    <FieldLabel optional>Category</FieldLabel>
                    <input
                      value={postCategory}
                      onChange={(e) => setPostCategory(e.target.value)}
                      placeholder="e.g. Wedding, Portrait, Behind the Scenes"
                      list="bts-category-suggestions"
                      className={inputCls}
                    />
                    <datalist id="bts-category-suggestions">
                      {CATEGORY_SUGGESTIONS.map((c) => <option key={c} value={c} />)}
                    </datalist>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <FieldLabel optional>Cover media</FieldLabel>
                    <MediaUploader
                      value={annMedia}
                      onChange={setAnnMedia}
                      kind="announcement"
                      optional
                      compact
                      onUploadingChange={setAnnUploading}
                    />
                  </div>
                  <div>
                    <FieldLabel>Title</FieldLabel>
                    <input
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      placeholder="e.g. New Year promo — 20% off wedding packages"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel optional>Description</FieldLabel>
                    <textarea
                      value={annDescription}
                      onChange={(e) => setAnnDescription(e.target.value)}
                      placeholder="Tell clients what this announcement is about…"
                      rows={4}
                      className={`${inputCls} resize-y`}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <FieldLabel optional>Tag</FieldLabel>
                      <input
                        value={annTag}
                        onChange={(e) => setAnnTag(e.target.value)}
                        placeholder="Promo, Holiday, News…"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <FieldLabel optional>Call to action</FieldLabel>
                      <input
                        value={annCta}
                        onChange={(e) => setAnnCta(e.target.value)}
                        placeholder="Book now, Learn more…"
                        className={inputCls}
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-neutral-200 bg-neutral-50/70 px-5 py-4 dark:border-neutral-800 dark:bg-neutral-900/70">
              <p className="hidden items-center gap-1.5 text-[11px] text-neutral-400 sm:flex">
                <Sparkles className="h-3.5 w-3.5" />
                Published items appear in the photographer app right away.
              </p>
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeComposer}
                  disabled={saving}
                  className="rounded-xl px-4 py-2.5 text-sm font-medium text-neutral-500 transition hover:bg-neutral-200/70 disabled:opacity-50 dark:hover:bg-neutral-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={tab === 'posts' ? submitPost : submitAnnouncement}
                  disabled={saving || (tab === 'posts' ? (!postMedia || postUploading) : annUploading)}
                  className="inline-flex items-center gap-2 rounded-xl bg-accent-dark px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {saving ? 'Publishing…' : 'Publish'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Detail / moderation modal ──────────────────────────────────── */}
      {detail && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={closeDetail}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl dark:bg-neutral-900 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
              <div>
                <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  {detail.kind === 'post' ? 'Edit BTS post' : 'Edit announcement'}
                </h2>
                <p className="text-xs text-neutral-400">Changes apply immediately in the user app</p>
              </div>
              <button
                type="button"
                onClick={closeDetail}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5">
              {detailError && <div className="mb-4"><ErrorBanner message={detailError} /></div>}

              {detailLoading ? (
                <div className="flex items-center justify-center gap-2 py-14 text-sm text-neutral-400">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <FieldLabel optional={detail.kind === 'announcement'}>Media</FieldLabel>
                    <MediaUploader
                      value={
                        dDraft.media_url
                          ? {
                              url: dDraft.media_url,
                              media_type: dDraft.media_type === 'video' ? 'video' : 'image',
                            }
                          : null
                      }
                      onChange={(v) =>
                        setDDraft({
                          ...dDraft,
                          media_url: v?.url || null,
                          media_type: v?.media_type || null,
                        })
                      }
                      kind={detail.kind === 'post' ? 'post' : 'announcement'}
                      optional={detail.kind === 'announcement'}
                      compact
                      onUploadingChange={setDetailUploading}
                    />
                  </div>

                  <div>
                    <FieldLabel optional>Title</FieldLabel>
                    <input
                      value={dDraft.title}
                      onChange={(e) => setDDraft({ ...dDraft, title: e.target.value })}
                      placeholder="Title"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel optional>{detail.kind === 'post' ? 'Caption' : 'Description'}</FieldLabel>
                    <textarea
                      value={dDraft.caption}
                      onChange={(e) => setDDraft({ ...dDraft, caption: e.target.value })}
                      placeholder={detail.kind === 'post' ? 'Caption' : 'Description'}
                      rows={3}
                      className={`${inputCls} resize-y`}
                    />
                  </div>
                  {detail.kind === 'post' && (
                    <div>
                      <FieldLabel optional>Category</FieldLabel>
                      <input
                        value={dDraft.category}
                        onChange={(e) => setDDraft({ ...dDraft, category: e.target.value })}
                        placeholder="Category"
                        list="bts-category-suggestions"
                        className={inputCls}
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <FieldLabel>Visibility</FieldLabel>
                      <select
                        value={dDraft.visibility}
                        onChange={(e) => setDDraft({ ...dDraft, visibility: e.target.value })}
                        className={inputCls}
                      >
                        <option value="global">Global — every client</option>
                        <option value="assigned_only">Assigned only — linked clients</option>
                      </select>
                    </div>
                    <div>
                      <FieldLabel>Status</FieldLabel>
                      <select
                        value={dDraft.is_active ? 'active' : 'hidden'}
                        onChange={(e) => setDDraft({ ...dDraft, is_active: e.target.value === 'active' })}
                        className={inputCls}
                      >
                        <option value="active">Published</option>
                        <option value="hidden">Unpublished</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <FieldLabel optional>
                        <Clock className="h-3 w-3" /> Expires
                      </FieldLabel>
                      <input
                        type="datetime-local"
                        value={dDraft.expires_at}
                        onChange={(e) => setDDraft({ ...dDraft, expires_at: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <FieldLabel optional>
                        <Calendar className="h-3 w-3" /> Go live at
                      </FieldLabel>
                      <input
                        type="datetime-local"
                        value={dDraft.scheduled_for}
                        onChange={(e) => setDDraft({ ...dDraft, scheduled_for: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                  </div>

                  {detailPost && (
                    <div className="grid grid-cols-5 gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-800/50">
                      {[
                        ['Views', detailPost.views_count],
                        ['Likes', detailPost.likes_count],
                        ['Clicks', detailPost.clicks_count],
                        ['Comments', detailPost.comments_count],
                        ['Shares', detailPost.shares_count],
                      ].map(([label, value]) => (
                        <div key={String(label)} className="text-center">
                          <p className="text-sm font-bold text-neutral-900 dark:text-neutral-100">{Number(value) || 0}</p>
                          <p className="text-[10px] uppercase tracking-wide text-neutral-400">{label}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {detailAnnouncement && (
                    <p className="text-xs text-neutral-400">
                      Created {formatDate(detailAnnouncement.created_at)}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-neutral-200 bg-neutral-50/70 px-5 py-4 dark:border-neutral-800 dark:bg-neutral-900/70">
              <button
                type="button"
                onClick={deleteDetail}
                disabled={detailSaving || detailLoading || detailUploading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:hover:bg-red-900/20"
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeDetail}
                  disabled={detailSaving}
                  className="rounded-xl px-4 py-2 text-sm font-medium text-neutral-500 transition hover:bg-neutral-200/70 disabled:opacity-50 dark:hover:bg-neutral-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveDetail}
                  disabled={detailSaving || detailLoading || detailUploading}
                  className="inline-flex items-center gap-2 rounded-xl bg-accent-dark px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {detailSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {detailSaving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </EpixPage>
  );
};

export default BTSPage;
