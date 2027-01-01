import { supabase } from '../lib/supabase';
import type { Database } from '../types/supabase';
import {
  demoAnnouncements,
  demoGalleryPhotosByGalleryId,
  demoPortfolioItems,
  demoBtsPosts,
  demoPackages,
  demoBookings,
  demoPayments,
  isDemoModeEnabled,
} from '../lib/demo';

export type Gallery = Database['public']['Tables']['galleries']['Row'] & {
  cover_photo?: string; // Signed URL
  photo_count?: number;
};

export type Photo = Database['public']['Tables']['gallery_photos']['Row'] & {
  url: string; // Signed URL for full image
  thumbnailUrl?: string; // Signed URL for thumbnail
  variant: 'clean' | 'watermarked';
};

export type GalleryCover = {
  url: string;
  variant: 'clean' | 'watermarked';
};

async function invokeClientGalleryPhotos<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('client_gallery_photos', { body });
  if (!error) return data as T;

  let message = error.message || 'Unable to load gallery photos';
  let code = '';
  try {
    const context = (error as any).context;
    if (context && typeof context.json === 'function') {
      const errorBody = await context.json();
      if (errorBody?.error) message = errorBody.error;
      if (errorBody?.code) code = errorBody.code;
    }
  } catch {
    // Ignore response parsing errors and keep the original message.
  }
  const wrapped = new Error(message);
  (wrapped as any).code = code;
  throw wrapped;
}

export type Notification = Database['public']['Tables']['notifications']['Row'];
export type PaymentStatus = Database['public']['Tables']['payments']['Row']['status'];
export type PortfolioItem = {
  id: string;
  title: string | null;
  media_url: string;
  image_url: string | null;
  photo_url: string | null;
  images: { url: string; caption?: string | null }[] | null;
  media_type: 'image' | 'video';
  category: string | null;
  content_type: 'bts' | 'portfolio';
  is_public: boolean;
  is_top_rated: boolean;
  likes_count: number;
  shares_count: number;
  created_at: string;
  expires_at: string | null;
  created_by: string | null;
  package_id: string | null;
};

/**
 * Client-Side API Contract
 * Implements the "Client" portion of the Master API Contract.
 */
export const ClientService = {
  
  /**
   * 1. AUTH & USER PROFILE
   */
  profile: {
    getMe: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('id', user.id)
        .single();
      
      if (error) throw error;
      return data;
    },

    update: async (updates: { name?: string; phone?: string; email?: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { error } = await supabase
        .from('user_profiles')
        .update(updates)
        .eq('id', user.id);
        
      if (error) throw error;
      return true;
    }
  },

  clients: {
    ensureLinkedRecordsForCurrentUser: async (): Promise<number> => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return 0;
      const { data: profile } = await supabase
        .from('user_profiles')
        .select('name, phone, email')
        .eq('id', user.id)
        .maybeSingle();
      const { data: unlocked, error } = await supabase
        .from('galleries')
        .select('owner_admin_id, unlocked_galleries!inner(user_id)')
        .eq('unlocked_galleries.user_id', user.id);
      if (error || !unlocked) return 0;
      const adminIds = Array.from(new Set(unlocked.map((g: any) => g.owner_admin_id).filter(Boolean)));
      
      if (adminIds.length === 0) return 0;
      
      let created = 0;
      for (const adminId of adminIds) {
        const { data: existing } = await supabase
          .from('clients')
          .select('id')
          .eq('owner_admin_id', adminId)
          .eq('user_id', user.id)
          .maybeSingle();
        if (!existing?.id) {
          const { data: inserted } = await supabase
            .from('clients')
            .insert({
              owner_admin_id: adminId,
              user_id: user.id,
              name: profile?.name ?? 'Client',
              phone: profile?.phone ?? null,
              email: profile?.email ?? null
            })
            .select('id')
            .single();
          if (inserted?.id) created += 1;
        }
      }
      return created;
    }
  },

  /**
   * 2. GALLERY & PHOTO APIs
   */
  gallery: {
    list: async (): Promise<Gallery[]> => {
      if (await isDemoModeEnabled()) {
        return demoGalleryPhotosByGalleryId
          ? []
          : [];
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Fetch ALL client records for this user (multi-admin support)
      const { data: clients, error: clientError } = await supabase
        .from('clients')
        .select('id')
        .eq('user_id', user.id);

      if (clientError) throw clientError;
      if (!clients || clients.length === 0) return [];

      const clientIds = clients.map((c: any) => c.id);

      const { data, error } = await supabase
        .from('galleries')
        .select('*')
        .in('client_id', clientIds)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data;
    },

    /**
     * Download/View Photos
     * Logic: Allowed ONLY if payment_status = PAID (or gallery is unlocked)
     */
    getPhotos: async (galleryId: string, _options?: { thumbnailsOnly?: boolean }): Promise<Photo[]> => {
      if (await isDemoModeEnabled()) {
        return (demoGalleryPhotosByGalleryId[galleryId] ?? []) as Photo[];
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Server-side enforcement: unpaid/locked galleries only receive signed,
      // capped, tiled-watermark preview URLs. Clean originals are signed only
      // for paid + unlocked galleries. See supabase/functions/client_gallery_photos.
      const response = await invokeClientGalleryPhotos<{
        variant?: 'clean' | 'watermarked';
        photos?: Array<Record<string, any>>;
      }>({ gallery_id: galleryId });

      const photos = Array.isArray(response?.photos) ? response.photos : [];
      return photos.map((photo) => {
        const variant: 'clean' | 'watermarked' =
          photo.variant === 'clean' && response?.variant === 'clean' ? 'clean' : 'watermarked';
        const url = typeof photo.url === 'string' ? photo.url : '';
        const thumbnailUrl = typeof photo.thumbnailUrl === 'string' && photo.thumbnailUrl
          ? photo.thumbnailUrl
          : url;
        return {
          ...photo,
          url,
          thumbnailUrl,
          variant,
        } as Photo;
      });
    },

    /**
     * Resolve cover images server-side. Unpaid galleries receive signed preview
     * URLs; paid galleries receive signed clean URLs.
     */
    getCovers: async (galleryIds: string[]): Promise<Record<string, GalleryCover>> => {
      const ids = Array.from(new Set((galleryIds || []).filter((id) => typeof id === 'string' && id.length > 0)));
      if (ids.length === 0) return {};
      try {
        const response = await invokeClientGalleryPhotos<{ covers?: Record<string, GalleryCover> }>({
          action: 'covers',
          gallery_ids: ids,
        });
        return response?.covers && typeof response.covers === 'object' ? response.covers : {};
      } catch (error) {
        console.warn('[ClientService] Failed to resolve gallery covers:', error);
        return {};
      }
    },

    /**
     * Ask the server for a clean download URL. Refuses unpaid/locked galleries
     * with code UNPAID_PREVIEW instead of ever exposing an original.
     */
    getDownloadUrl: async (photoId: string): Promise<{
      url: string;
      file_name?: string | null;
      file_size?: number | null;
      mime_type?: string | null;
      is_original?: boolean;
    }> => {
      return invokeClientGalleryPhotos({
        action: 'download',
        photo_id: photoId,
      });
    }
  },

  tempUploads: {
    syncForCurrentUser: async () => {
      const { data, error } = await supabase.rpc('sync_temp_uploads_for_user', { p_access_code: null });
      if (error) throw error;
      return data;
    },
    syncByAccessCode: async (accessCode: string) => {
      const normalizedCode = accessCode.trim().toUpperCase();
      const { data, error } = await supabase.rpc('sync_temp_uploads_for_user', { p_access_code: normalizedCode });
      if (error) throw error;
      return data;
    }
  },

  /**
   * 4. NOTIFICATIONS SYSTEM
   */
  notifications: {
    list: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false });
        
      if (error) throw error;
      return data;
    },

    markRead: async (id: string) => {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('id', id);
        
      if (error) throw error;
      return true;
    }
  },

  /**
   * 5. BTS MEDIA LOGIC
   */
  bts: {
    list: async (): Promise<Database['public']['Tables']['bts_posts']['Row'][]> => {
      if (await isDemoModeEnabled()) {
        return demoBtsPosts;
      }
      const nowIso = new Date().toISOString();

      // Get linked admin IDs
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      const { data: myClients } = await supabase
        .from('clients')
        .select('owner_admin_id')
        .eq('user_id', user.id);
      const adminIds = (myClients || []).map((c: any) => c.owner_admin_id).filter(Boolean);

      let query = supabase
        .from('bts_posts')
        .select('*')
        .eq('is_active', true)
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
        .or(`scheduled_for.is.null,scheduled_for.lte.${nowIso}`)
        .order('created_at', { ascending: false })
        .limit(50);

      // Filter by linked admins only
      if (adminIds.length > 0) {
        query = query.in('created_by', adminIds);
      } else {
        // No linked admins - return empty
        return [];
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    }
  },

  /**
   * 6. MESSAGING SYSTEM
   */
  messaging: {
    list: async (clientId: string) => {
      const { data: { user } } = await supabase.auth.getUser();
      const messageClientId = user?.id ?? clientId;
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('client_id', messageClientId)
        .order('created_at', { ascending: true });
        
      if (error) throw error;
      return data;
    },

    send: async (clientId: string, ownerAdminId: string, content: string) => {
      const { data: { user } } = await supabase.auth.getUser();
      const messageClientId = user?.id ?? clientId;
      const { data, error } = await supabase
        .from('messages')
        .insert({
          client_id: messageClientId,
          owner_admin_id: ownerAdminId,
          sender_role: 'client',
          content: content,
          is_read: false
        })
        .select()
        .single();
        
      if (error) throw error;
      return data;
    },

    getClientForAdmin: async (adminId: string) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      const { data, error } = await supabase
        .from('clients')
        .select('id, owner_admin_id')
        .eq('user_id', user.id)
        .eq('owner_admin_id', adminId)
        .maybeSingle();

      if (error) return null;
      return data;
    }
  },

  /**
   * 7. ANNOUNCEMENTS
   */
  announcements: {
    list: async () => {
      if (await isDemoModeEnabled()) {
        return demoAnnouncements.map((item) => ({
          ...item,
          announcement_comments: [],
          announcement_reactions: [],
          user_profiles: { id: 'demo-admin', name: 'Epix Visuals Team', avatar_url: null },
        }));
      }

      // Get linked admin IDs
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      const { data: myClients } = await supabase
        .from('clients')
        .select('owner_admin_id')
        .eq('user_id', user.id);
      const adminIds = (myClients || []).map((c: any) => c.owner_admin_id).filter(Boolean);

      let query = supabase
        .from('announcements')
        .select(`
          *,
          announcement_comments (id, client_id, comment, created_at, user_profiles:client_id (id, name, avatar_url)),
          announcement_reactions (id, user_id, reaction_emoji),
          user_profiles:owner_admin_id (id, name, avatar_url)
        `)
        .eq('is_active', true)
        .or('expires_at.is.null,expires_at.gt.' + new Date().toISOString())
        .order('created_at', { ascending: false });

      // Filter by linked admins only
      if (adminIds.length > 0) {
        query = query.in('owner_admin_id', adminIds);
      } else {
        return [];
      }

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    },

    listByAdmin: async (adminId: string) => {
      const { data, error } = await supabase
        .from('announcements')
        .select(`
          *,
          announcement_comments (id, client_id, comment, created_at, user_profiles:client_id (id, name, avatar_url)),
          announcement_reactions (id, user_id, reaction_emoji)
        `)
        .eq('owner_admin_id', adminId)
        .eq('is_active', true)
        .or('expires_at.is.null,expires_at.gt.' + new Date().toISOString())
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    },

    get: async (id: string) => {
      if (await isDemoModeEnabled()) {
        return demoAnnouncements.find((item) => item.id === id) ?? demoAnnouncements[0];
      }
      const { data, error } = await supabase
        .from('announcements')
        .select(`
          *,
          announcement_comments (id, client_id, comment, created_at, user_profiles:client_id (id, name, avatar_url)),
          announcement_reactions (id, user_id, reaction_emoji),
          user_profiles:owner_admin_id (id, name, avatar_url)
        `)
        .eq('id', id)
        .eq('is_active', true)
        .single();

      if (error) throw error;
      return data;
    },

    addComment: async (announcementId: string, content: string) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Get client record for this user to get client_id
      let { data: client, error: clientError } = await supabase
        .from('clients')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (clientError) throw clientError;

      // Fix: if no client row exists, auto-create one for new users
      if (!client?.id) {
        await ClientService.clients.ensureLinkedRecordsForCurrentUser();
        const { data: retried, error: retryError } = await supabase
          .from('clients')
          .select('id')
          .eq('user_id', user.id)
          .maybeSingle();
        if (retryError) throw retryError;
        if (!retried?.id) throw new Error('Could not create client profile. Please contact support.');
        client = retried;
      }

      const { data, error } = await supabase
        .from('announcement_comments')
        .insert({
          announcement_id: announcementId,
          client_id: user.id,
          comment: content
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },

    addReaction: async (announcementId: string, reactionEmoji: string) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Try to insert, if it already exists, delete it (toggle behavior)
      const { data: existing } = await supabase
        .from('announcement_reactions')
        .select('id')
        .eq('announcement_id', announcementId)
        .eq('user_id', user.id)
        .eq('reaction_emoji', reactionEmoji)
        .maybeSingle();

      if (existing) {
        // Already reacted with this emoji, remove it
        await supabase
          .from('announcement_reactions')
          .delete()
          .eq('id', existing.id);
        return null;
      }

      // Add new reaction
      const { data, error } = await supabase
        .from('announcement_reactions')
        .insert({
          announcement_id: announcementId,
          user_id: user.id,
          reaction_emoji: reactionEmoji
        })
        .select()
        .single();

      if (error && (error as any)?.code !== '23505') throw error;
      return data;
    },

    deleteComment: async (commentId: string) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { error } = await supabase
        .from('announcement_comments')
        .delete()
        .eq('id', commentId)
        .eq('client_id', user.id);

      if (error) throw error;
      return true;
    },

    subscribeToAnnouncements: (callback: (payload: any) => void) => {
      const channel = supabase
        .channel('public:announcements')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, callback)
        .subscribe();
      return () => supabase.removeChannel(channel);
    },

    subscribeToComments: (announcementId: string, callback: (payload: any) => void) => {
      const channel = supabase
        .channel(`public:comments:${announcementId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'announcement_comments', filter: `announcement_id=eq.${announcementId}` }, callback)
        .subscribe();
      return () => supabase.removeChannel(channel);
    },

    subscribeToReactions: (announcementId: string, callback: (payload: any) => void) => {
      const channel = supabase
        .channel(`public:reactions:${announcementId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'announcement_reactions', filter: `announcement_id=eq.${announcementId}` }, callback)
        .subscribe();
      return () => supabase.removeChannel(channel);
    }
  },

  /**
  /**
   * 8. PORTFOLIO
   */
  portfolio: {
    list: async (): Promise<PortfolioItem[]> => {
      if (await isDemoModeEnabled()) {
        return demoPortfolioItems as PortfolioItem[];
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Get linked admin IDs (multi-admin support)
      const { data: myClients } = await supabase
        .from('clients')
        .select('owner_admin_id')
        .eq('user_id', user.id);
      const adminIds = (myClients || []).map((c: any) => c.owner_admin_id).filter(Boolean);

      // No linked admins - return empty
      if (adminIds.length === 0) return [];

      let query = supabase
        .from('portfolio_items')
        .select('*')
        .in('admin_id', adminIds);

      const { data, error } = await query.order('created_at', { ascending: false });
        
      if (error) throw error;
      return (data || []) as PortfolioItem[];
    },

    listByType: async (contentType: 'bts' | 'portfolio'): Promise<PortfolioItem[]> => {
      if (await isDemoModeEnabled()) {
        return demoPortfolioItems.filter((item) => item.content_type === contentType) as PortfolioItem[];
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: myClients } = await supabase
        .from('clients')
        .select('owner_admin_id')
        .eq('user_id', user.id);
      const adminIds = (myClients || []).map((c: any) => c.owner_admin_id).filter(Boolean);

      // No linked admins - return empty
      if (adminIds.length === 0) return [];

      let query = supabase
        .from('portfolio_items')
        .select('*')
        .eq('is_featured', contentType === 'portfolio')
        .in('admin_id', adminIds);

      const { data, error } = await query.order('created_at', { ascending: false });
        
      if (error) throw error;
      return (data || []) as PortfolioItem[];
    },

    listTopRated: async (): Promise<PortfolioItem[]> => {
      if (await isDemoModeEnabled()) {
        return demoPortfolioItems.filter((item) => item.is_top_rated) as PortfolioItem[];
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: myClients } = await supabase
        .from('clients')
        .select('owner_admin_id')
        .eq('user_id', user.id);
      const adminIds = (myClients || []).map((c: any) => c.owner_admin_id).filter(Boolean);

      // No linked admins - return empty
      if (adminIds.length === 0) return [];

      let query = supabase
        .from('portfolio_items')
        .select('*')
        .eq('is_top_rated', true)
        .in('admin_id', adminIds);

      const { data, error } = await query.order('created_at', { ascending: false });
        
      if (error) throw error;
      return (data || []) as PortfolioItem[];
    },

    subscribeToPortfolio: (callback: (payload: any) => void) => {
      const channel = supabase
        .channel('public:portfolio_items')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'portfolio_items', filter: 'is_active=eq.true' }, callback)
        .subscribe();
      return () => supabase.removeChannel(channel);
    },

    toggleLike: async (itemId: string) => {
      if (await isDemoModeEnabled()) {
        return true;
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: existing } = await supabase
        .from('portfolio_likes')
        .select('id')
        .eq('user_id', user.id)
        .eq('portfolio_item_id', itemId)
        .maybeSingle();

      if (existing) {
        await supabase
          .from('portfolio_likes')
          .delete()
          .eq('id', existing.id);
        return false; // Unliked
      } else {
        await supabase
          .from('portfolio_likes')
          .insert({
            user_id: user.id,
            portfolio_item_id: itemId
          });
        return true; // Liked
      }
    },

    incrementShare: async (itemId: string) => {
      const { error } = await (supabase as any).rpc('increment_portfolio_shares', { item_id: itemId });
      if (error) {
        // Fallback if RPC doesn't exist
        const { data } = await supabase.from('portfolio_items').select('shares_count').eq('id', itemId).single();
        await supabase.from('portfolio_items').update({ shares_count: (data?.shares_count || 0) + 1 }).eq('id', itemId);
      }
    }
  }
};
