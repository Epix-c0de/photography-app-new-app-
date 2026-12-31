/**
 * Epix API client.
 *
 * Uses PicPeak's admin session cookie — the same login that opens the admin
 * dashboard. No separate Supabase sign-in is required to view these pages.
 */

import { api } from '../../config/api';

export const epixAuth = {
  session: () => api.get('/epix/auth/session').then((r) => r.data),
};

// ── Bookings ──────────────────────────────────────────────────────
export const epixBookings = {
  list: () => api.get('/epix/bookings').then((r) => r.data),
  create: (data: unknown) => api.post('/epix/bookings', data).then((r) => r.data),
  update: (id: string, data: unknown) => api.patch(`/epix/bookings/${id}`, data).then((r) => r.data),
  availability: () => api.get('/epix/bookings/availability').then((r) => r.data),
  setAvailability: (data: unknown) => api.put('/epix/bookings/availability', data).then((r) => r.data),
};

// ── Packages ──────────────────────────────────────────────────────
export const epixPackages = {
  list: () => api.get('/epix/packages').then((r) => r.data),
  create: (data: unknown) => api.post('/epix/packages', data).then((r) => r.data),
  update: (id: string, data: unknown) => api.patch(`/epix/packages/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/epix/packages/${id}`).then((r) => r.data),
};

// ── Clients ───────────────────────────────────────────────────────
export const epixClients = {
  list: () => api.get('/epix/clients').then((r) => r.data),
  create: (data: { name?: string; phone: string }) =>
    api.post('/epix/clients', data).then((r) => r.data),
  remove: (id: string) => api.delete(`/epix/clients/${id}`).then((r) => r.data),
  galleries: (id: string) => api.get(`/epix/clients/${id}/galleries`).then((r) => r.data),
};

// ── Transactions ──────────────────────────────────────────────────
export const epixTransactions = {
  list: (params?: { status?: string; search?: string; limit?: number }) =>
    api.get('/epix/transactions', { params }).then((r) => r.data),
};

// ── Reviews ───────────────────────────────────────────────────────
export const epixReviews = {
  list: () => api.get('/epix/reviews').then((r) => r.data),
  request: (data: { gallery_id: string; client_id: string; method: 'sms' | 'whatsapp' }) =>
    api.post('/epix/reviews/request', data).then((r) => r.data),
};

// ── BTS & Announcements ───────────────────────────────────────────
export type EpixMediaUpload = {
  url: string;
  media_type: 'image' | 'video';
  path?: string;
  size?: number;
  name?: string;
};

export const epixBts = {
  uploadMedia: (file: File, kind: 'post' | 'announcement' = 'post') => {
    const form = new FormData();
    const folder = kind === 'announcement' ? 'announcement' : 'bts';
    form.append('kind', folder);
    form.append('file', file);
    return api
      .post<EpixMediaUpload>(`/epix/bts/upload?kind=${folder}`, form)
      .then((r) => r.data);
  },
  posts: () => api.get('/epix/bts/posts').then((r) => r.data),
  createPost: (data: unknown) => api.post('/epix/bts/posts', data).then((r) => r.data),
  post: (id: string) => api.get(`/epix/bts/posts/${encodeURIComponent(id)}`).then((r) => r.data),
  updatePost: (id: string, data: unknown) =>
    api.patch(`/epix/bts/posts/${encodeURIComponent(id)}`, data).then((r) => r.data),
  removePost: (id: string) => api.delete(`/epix/bts/posts/${encodeURIComponent(id)}`).then((r) => r.data),

  announcements: () => api.get('/epix/bts/announcements').then((r) => r.data),
  createAnnouncement: (data: unknown) =>
    api.post('/epix/bts/announcements', data).then((r) => r.data),
  announcement: (id: string) =>
    api.get(`/epix/bts/announcements/${encodeURIComponent(id)}`).then((r) => r.data),
  updateAnnouncement: (id: string, data: unknown) =>
    api.patch(`/epix/bts/announcements/${encodeURIComponent(id)}`, data).then((r) => r.data),
  removeAnnouncement: (id: string) =>
    api.delete(`/epix/bts/announcements/${encodeURIComponent(id)}`).then((r) => r.data),
};

// ── Social ────────────────────────────────────────────────────────
export const epixSocial = {
  connections: () => api.get('/epix/social/connections').then((r) => r.data),
  connect: (platform: string) => api.post('/epix/social/connect', { platform }).then((r) => r.data),
  disconnect: (platform: string) => api.post('/epix/social/disconnect', { platform }).then((r) => r.data),
  shares: () => api.get('/epix/social/shares').then((r) => r.data),
};

// ── Inbox ─────────────────────────────────────────────────────────
export const epixInbox = {
  conversations: () => api.get('/epix/inbox/conversations').then((r) => r.data),
  messages: (clientId: string) => api.get(`/epix/inbox/messages/${clientId}`).then((r) => r.data),
  send: (data: { client_id: string; content: string }) =>
    api.post('/epix/inbox/messages', data).then((r) => r.data),
  markRead: (clientId: string) =>
    api.patch(`/epix/inbox/messages/read/${clientId}`).then((r) => r.data),
};

// ── Notifications ─────────────────────────────────────────────────
export const epixNotifications = {
  list: () => api.get('/epix/notifications').then((r) => r.data),
  broadcast: (data: { title: string; message: string; clientIds: string[]; sendSms?: boolean }) =>
    api.post('/epix/notifications', data).then((r) => r.data),
};

// ── Support ───────────────────────────────────────────────────────
export const epixSupport = {
  messages: () => api.get('/epix/support/messages').then((r) => r.data),
  send: (content: string) => api.post('/epix/support/messages', { content }).then((r) => r.data),
  markRead: () => api.patch('/epix/support/messages/read').then((r) => r.data),
  settings: () => api.get('/epix/support/settings').then((r) => r.data),
};

// ── SMS ───────────────────────────────────────────────────────────
export const epixSms = {
  credits: () => api.get('/epix/sms/credits').then((r) => r.data),
  logs: () => api.get('/epix/sms/logs').then((r) => r.data),
  send: (data: { to: string; message: string }) => api.post('/epix/sms/send', data).then((r) => r.data),
  buy: (data: { package_id: string; phone: string }) =>
    api.post('/epix/sms/buy', data).then((r) => r.data),
};

// ── Settings ──────────────────────────────────────────────────────
export const epixSettings = {
  branding: {
    get: () => api.get('/epix/settings/branding').then((r) => r.data),
    update: (data: unknown) => api.put('/epix/settings/branding', data).then((r) => r.data),
  },
  watermark: {
    get: () => api.get('/epix/settings/watermark').then((r) => r.data),
    update: (data: unknown) => api.put('/epix/settings/watermark', data).then((r) => r.data),
  },
  receipt: {
    get: () => api.get('/epix/settings/receipt').then((r) => r.data),
    update: (data: unknown) => api.put('/epix/settings/receipt', data).then((r) => r.data),
  },
  payment: {
    get: () => api.get('/epix/settings/payment').then((r) => r.data),
    update: (data: unknown) => api.put('/epix/settings/payment', data).then((r) => r.data),
  },
  ussd: {
    get: () => api.get('/epix/settings/ussd').then((r) => r.data),
    update: (data: unknown) => api.put('/epix/settings/ussd', data).then((r) => r.data),
  },
  delivery: {
    get: () => api.get('/epix/settings/delivery').then((r) => r.data),
  },
  security: {
    update: (data: { name?: string; phone?: string }) =>
      api.put('/epix/settings/security', data).then((r) => r.data),
  },
};

// ── Storage Settings (super-admin) ────────────────────────────────
export const epixStorage = {
  // backend config (superadmin only; secrets never returned)
  get: () => api.get('/epix/storage').then((r) => r.data),
  update: (data: unknown) => api.put('/epix/storage', data).then((r) => r.data),
  test: (data?: unknown) => api.post('/epix/storage/test', data || {}).then((r) => r.data),
  plan: () => api.get('/epix/storage/plan').then((r) => r.data),

  // photographer quota (any authenticated admin)
  status: () => api.get('/admin/storage/status').then((r) => r.data),
  upgradeOptions: () => api.get('/admin/storage/upgrade-options').then((r) => r.data),
  upgrade: (tierId: number) => api.post('/admin/storage/upgrade', { tier_id: tierId }).then((r) => r.data),
  orders: () => api.get('/admin/storage/orders').then((r) => r.data),
  cancelOrder: (id: string) => api.post(`/admin/storage/orders/${encodeURIComponent(id)}/cancel`).then((r) => r.data),

  // superadmin console
  adminOverview: () => api.get('/admin/storage/admin/overview').then((r) => r.data),
  setPool: (payload: { capacity_bytes?: number; capacity_gb?: number }) =>
    api.put('/admin/storage/admin/pool', payload).then((r) => r.data),
  saveTier: (data: unknown) => api.post('/admin/storage/admin/tiers', data).then((r) => r.data),
  deleteTier: (id: number) => api.delete(`/admin/storage/admin/tiers/${id}`).then((r) => r.data),
  allocate: (photographerId: number, tierId: number) =>
    api.post('/admin/storage/admin/allocate', { photographer_id: photographerId, tier_id: tierId }).then((r) => r.data),
  confirmOrder: (id: string, providerRef: string) =>
    api.post(`/admin/storage/admin/orders/${encodeURIComponent(id)}/confirm`, { provider_ref: providerRef }).then((r) => r.data),
  adminCancelOrder: (id: string) =>
    api.post(`/admin/storage/admin/orders/${encodeURIComponent(id)}/cancel`).then((r) => r.data),
  ackAlert: (id: number) =>
    api.post(`/admin/storage/admin/alerts/${id}/ack`).then((r) => r.data),
  reconcile: () => api.post('/admin/storage/admin/reconcile').then((r) => r.data),
};

// ── Analytics ─────────────────────────────────────────────────────
export const epixAnalytics = {
  overview: () => api.get('/epix/analytics/overview').then((r) => r.data),
  recent: () => api.get('/epix/analytics/recent').then((r) => r.data),
};
