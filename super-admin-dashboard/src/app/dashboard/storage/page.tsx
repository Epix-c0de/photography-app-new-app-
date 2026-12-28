'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

type StoragePhotographer = {
  admin_id: string;
  admin_name: string;
  email: string;
  role: string;
  is_suspended: boolean;
  tier_id: string | null;
  tier_name: string;
  tier_price_kes: number;
  base_storage_mb: number;
  extra_storage_mb: number;
  total_storage_mb: number;
  total_storage_bytes: number;
  used_bytes: number;
  used_mb: number;
  usage_percent: number;
  photo_count: number;
  video_count: number;
  gallery_count: number;
};

type StorageTier = {
  id: string;
  name: string;
  storage_mb: number;
  price_kes: number;
  is_active: boolean;
  display_order: number;
};

type StoragePurchase = {
  id: string;
  admin_id: string;
  admin_name?: string;
  tier_id: string | null;
  tier_name?: string | null;
  storage_mb: number;
  amount_kes: number;
  mpesa_receipt: string | null;
  phone_number: string | null;
  status: string;
  created_at: string;
};

type OverviewSummary = {
  photographer_count: number;
  total_allocated_mb: number;
  total_extra_mb: number;
  total_used_bytes: number;
};

type AssignMode = 'set' | 'add' | 'reset';

type StoragePool = {
  capacity_bytes: number;
  allocated_bytes: number;
  used_bytes: number;
  reserved_bytes: number;
  held_bytes: number;
  free_bytes: number;
  available_bytes: number;
  enforcement: boolean;
};

type StorageAlert = {
  id: number;
  kind: string;
  message: string;
  photographer_id: number | null;
  photographer_email?: string | null;
  order_id?: number | null;
  order_status?: string | null;
  created_at: string;
};

const formatMB = (mb: number) => {
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${Math.round(mb)} MB`;
};

const formatBytes = (bytes: number) => {
  if (bytes >= 1073741824) return `${(bytes / 1073741824).toFixed(2)} GB`;
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
};

async function authHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const { data } = await supabase.auth.getSession();
  if (data.session?.access_token) {
    headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  return headers;
}

export default function StoragePage() {
  const [photographers, setPhotographers] = useState<StoragePhotographer[]>([]);
  const [tiers, setTiers] = useState<StorageTier[]>([]);
  const [purchases, setPurchases] = useState<StoragePurchase[]>([]);
  const [summary, setSummary] = useState<OverviewSummary>({
    photographer_count: 0,
    total_allocated_mb: 0,
    total_extra_mb: 0,
    total_used_bytes: 0,
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'tiers' | 'purchases' | 'allocate' | 'pool' | 'alerts'>('overview');
  const [pool, setPool] = useState<StoragePool | null>(null);
  const [alerts, setAlerts] = useState<StorageAlert[]>([]);
  const [poolGb, setPoolGb] = useState('');
  const [savingPool, setSavingPool] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState('');
  const [selectedTier, setSelectedTier] = useState('');
  const [mode, setMode] = useState<AssignMode>('set');
  const [amountKes, setAmountKes] = useState('');
  const [mpesaReceipt, setMpesaReceipt] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [allocating, setAllocating] = useState(false);
  const [showNewTier, setShowNewTier] = useState(false);
  const [newTier, setNewTier] = useState({ name: '', storage_mb: 0, price_kes: 0 });
  const [toast, setToast] = useState('');
  const [search, setSearch] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/storage/admin/overview', {
        headers: await authHeaders(),
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load storage data');
      setPhotographers(json.photographers || []);
      setTiers(json.tiers || []);
      setPurchases(json.purchases || []);
      if (json.summary) setSummary(json.summary);
    } catch (e: any) {
      showToast(e?.message || 'Failed to load storage data');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadConsole = useCallback(async () => {
    try {
      const [poolRes, alertRes] = await Promise.all([
        fetch('/api/storage/admin/pool', { headers: await authHeaders(), cache: 'no-store' }),
        fetch('/api/storage/admin/alerts', { headers: await authHeaders(), cache: 'no-store' }),
      ]);
      if (poolRes.ok) {
        const json = await poolRes.json();
        if (json.pool) {
          setPool(json.pool);
          setPoolGb((prev) => (prev === '' ? (json.pool.capacity_bytes / 1073741824).toFixed(1) : prev));
        }
      }
      if (alertRes.ok) {
        const json = await alertRes.json();
        setAlerts(json.alerts || []);
      }
    } catch {
      /* console widgets are non-fatal; the tabs stay usable */
    }
  }, []);

  useEffect(() => {
    loadData();
    loadConsole();
  }, [loadData, loadConsole]);

  const handleSavePool = async () => {
    const gb = Number(poolGb);
    if (!Number.isFinite(gb) || gb < 0) {
      showToast('Enter a pool capacity in GB');
      return;
    }
    setSavingPool(true);
    try {
      const res = await fetch('/api/storage/admin/pool', {
        method: 'PUT',
        headers: await authHeaders(),
        body: JSON.stringify({ capacity_gb: gb }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to update the pool');
      if (json.pool) setPool(json.pool);
      showToast(`Pool capacity set to ${gb} GB`);
      await loadData();
    } catch (e: any) {
      showToast(e?.message || 'Failed to update the pool');
    } finally {
      setSavingPool(false);
    }
  };

  const handleAckAlert = async (alertId: number) => {
    try {
      const res = await fetch(`/api/storage/admin/alerts/${alertId}/ack`, {
        method: 'POST',
        headers: await authHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to acknowledge the alert');
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      showToast('Alert acknowledged');
    } catch (e: any) {
      showToast(e?.message || 'Failed to acknowledge the alert');
    }
  };

  const handleReconcile = async () => {
    setReconciling(true);
    try {
      const res = await fetch('/api/storage/admin/reconcile', {
        method: 'POST',
        headers: await authHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to reconcile usage');
      showToast('Usage reconciled against managed originals');
      await Promise.all([loadData(), loadConsole()]);
    } catch (e: any) {
      showToast(e?.message || 'Failed to reconcile usage');
    } finally {
      setReconciling(false);
    }
  };

  const handleAssign = async () => {
    if (!selectedAdmin) {
      showToast('Select a photographer first');
      return;
    }
    if (mode !== 'reset' && !selectedTier) {
      showToast('Select a storage tier first');
      return;
    }

    setAllocating(true);
    try {
      const payload: Record<string, unknown> = {
        admin_id: selectedAdmin,
        mode,
      };
      if (mode !== 'reset') {
        payload.tier_id = selectedTier;
        if (amountKes.trim() !== '') payload.amount_kes = Number(amountKes);
        if (mpesaReceipt.trim()) payload.mpesa_receipt = mpesaReceipt.trim();
        if (phoneNumber.trim()) payload.phone_number = phoneNumber.trim();
      }

      const res = await fetch('/api/storage/admin/assign', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to distribute storage');
      const photographer = json.photographer;
      showToast(
        mode === 'reset'
          ? `Reset ${photographer?.admin_name || 'photographer'} to the free base allowance`
          : `${photographer?.tier_name || 'Tier'} assigned to ${photographer?.admin_name || 'photographer'}`
      );
      await loadData();
    } catch (e: any) {
      showToast(e?.message || 'Failed to distribute storage');
    } finally {
      setAllocating(false);
    }
  };

  const handleCreateTier = async () => {
    if (!newTier.name.trim() || !newTier.storage_mb || newTier.price_kes === undefined) {
      showToast('Enter a tier name, storage size and price');
      return;
    }
    try {
      const res = await fetch('/api/storage/admin/tiers', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({
          name: newTier.name.trim(),
          storage_mb: newTier.storage_mb,
          price_kes: newTier.price_kes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to create tier');
      showToast('Tier created');
      setShowNewTier(false);
      setNewTier({ name: '', storage_mb: 0, price_kes: 0 });
      await loadData();
    } catch (e: any) {
      showToast(e?.message || 'Failed to create tier');
    }
  };

  const handleDeleteTier = async (tierId: string) => {
    if (!confirm('Delete this tier? Photographers already on it keep their allowance.')) return;
    try {
      const res = await fetch(`/api/storage/admin/tiers/${tierId}`, {
        method: 'DELETE',
        headers: await authHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to delete tier');
      showToast('Tier deleted');
      await loadData();
    } catch (e: any) {
      showToast(e?.message || 'Failed to delete tier');
    }
  };

  const filteredPhotographers = photographers.filter((p) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return (
      p.admin_name.toLowerCase().includes(term) ||
      (p.email || '').toLowerCase().includes(term) ||
      (p.tier_name || '').toLowerCase().includes(term)
    );
  });

  const selectedPhotographer = photographers.find((p) => p.admin_id === selectedAdmin) || null;
  const activeTiers = tiers.filter((t) => t.is_active !== false);

  if (loading && photographers.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin"
          style={{ borderColor: 'rgba(212,175,55,0.5)', borderTopColor: 'transparent' }} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed top-4 right-4 z-50 px-4 py-2 rounded-xl text-sm font-semibold max-w-md"
          style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37', border: '1px solid rgba(212,175,55,0.3)' }}>
          {toast}
        </div>
      )}

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black" style={{ color: '#D4AF37' }}>Cloud Storage Distribution</h1>
          <p className="text-sm mt-1" style={{ color: 'rgba(255,255,255,0.4)' }}>
            Assign storage tiers, track cloud usage and manage plan allowances for every photographer
          </p>
        </div>
        <button onClick={() => loadData()} disabled={loading}
          className="px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-40"
          style={{ background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.7)', border: '1px solid rgba(255,255,255,0.08)' }}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl p-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <p className="text-xs font-semibold" style={{ color: 'rgba(255,255,255,0.4)' }}>Total Allocated</p>
          <p className="text-2xl font-black mt-1" style={{ color: '#D4AF37' }}>{formatMB(summary.total_allocated_mb)}</p>
          <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.3)' }}>Base + assigned tiers</p>
        </div>
        <div className="rounded-xl p-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <p className="text-xs font-semibold" style={{ color: 'rgba(255,255,255,0.4)' }}>Total Used</p>
          <p className="text-2xl font-black mt-1" style={{ color: '#F59E0B' }}>{formatBytes(summary.total_used_bytes)}</p>
          <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.3)' }}>Across cloud galleries</p>
        </div>
        <div className="rounded-xl p-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <p className="text-xs font-semibold" style={{ color: 'rgba(255,255,255,0.4)' }}>Tier Allowances</p>
          <p className="text-2xl font-black mt-1" style={{ color: '#10B981' }}>{formatMB(summary.total_extra_mb)}</p>
          <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.3)' }}>Distributed on top of base</p>
        </div>
        <div className="rounded-xl p-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <p className="text-xs font-semibold" style={{ color: 'rgba(255,255,255,0.4)' }}>Photographers</p>
          <p className="text-2xl font-black mt-1" style={{ color: '#8B5CF6' }}>{summary.photographer_count}</p>
          <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.3)' }}>{tiers.length} tiers configured</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {([
          ['overview', 'Overview'],
          ['tiers', 'Storage Tiers'],
          ['purchases', 'Assignments'],
          ['allocate', 'Distribute'],
          ['pool', 'Pool Capacity'],
          ['alerts', `Alerts${alerts.length ? ` (${alerts.length})` : ''}`],
        ] as const).map(([tab, label]) => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className="px-4 py-2 rounded-xl text-sm font-semibold transition-colors"
            style={{
              background: activeTab === tab ? 'rgba(212,175,55,0.15)' : 'rgba(255,255,255,0.03)',
              color: activeTab === tab ? '#D4AF37' : 'rgba(255,255,255,0.4)',
              border: `1px solid ${activeTab === tab ? 'rgba(212,175,55,0.3)' : 'rgba(255,255,255,0.06)'}`,
            }}>
            {label}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <input
            type="text"
            placeholder="Search photographers, emails or tiers..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full px-4 py-3 rounded-xl text-sm"
            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#fff' }}
          />
          <div className="rounded-xl overflow-x-auto" style={{ border: '1px solid rgba(255,255,255,0.06)' }}>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ background: 'rgba(255,255,255,0.03)' }}>
                  <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Photographer</th>
                  <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Plan</th>
                  <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Quota</th>
                  <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Used</th>
                  <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Usage</th>
                  <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Photos</th>
                  <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Videos</th>
                </tr>
              </thead>
              <tbody>
                {filteredPhotographers.map((p) => {
                  const percent = Math.min(Math.max(Number(p.usage_percent) || 0, 0), 100);
                  return (
                    <tr key={p.admin_id} style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                      <td className="px-4 py-3">
                        <p className="font-semibold" style={{ color: '#fff' }}>{p.admin_name}</p>
                        <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>{p.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 rounded-lg text-xs font-semibold"
                          style={{
                            background: p.extra_storage_mb > 0 ? 'rgba(212,175,55,0.14)' : 'rgba(255,255,255,0.06)',
                            color: p.extra_storage_mb > 0 ? '#D4AF37' : 'rgba(255,255,255,0.55)',
                          }}>
                          {p.tier_name || 'Free'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p style={{ color: 'rgba(255,255,255,0.75)' }}>{formatMB(p.total_storage_mb)}</p>
                        <p className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>
                          {formatMB(p.base_storage_mb)} base{p.extra_storage_mb > 0 ? ` + ${formatMB(p.extra_storage_mb)}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3" style={{ color: 'rgba(255,255,255,0.65)' }}>{formatBytes(p.used_bytes)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-20 h-2 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.1)' }}>
                            <div className="h-full rounded-full" style={{
                              width: `${percent}%`,
                              background: p.usage_percent >= 100 ? '#EF4444' : p.usage_percent > 80 ? '#F59E0B' : '#10B981',
                            }} />
                          </div>
                          <span className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>{Number(p.usage_percent || 0).toFixed(1)}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3" style={{ color: 'rgba(255,255,255,0.6)' }}>{p.photo_count.toLocaleString()}</td>
                      <td className="px-4 py-3" style={{ color: 'rgba(255,255,255,0.6)' }}>{p.video_count.toLocaleString()}</td>
                    </tr>
                  );
                })}
                {filteredPhotographers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-sm" style={{ color: 'rgba(255,255,255,0.35)' }}>
                      No photographers match this search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Storage Tiers Tab */}
      {activeTab === 'tiers' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm" style={{ color: 'rgba(255,255,255,0.4)' }}>
              Define the storage allowances you can distribute to photographers
            </p>
            <button onClick={() => setShowNewTier(true)}
              className="px-4 py-2 rounded-xl text-sm font-semibold"
              style={{ background: 'rgba(212,175,55,0.15)', color: '#D4AF37', border: '1px solid rgba(212,175,55,0.3)' }}>
              + New Tier
            </button>
          </div>

          {showNewTier && (
            <div className="rounded-xl p-4 space-y-3" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input placeholder="Tier name" value={newTier.name} onChange={e => setNewTier({ ...newTier, name: e.target.value })}
                  className="px-3 py-2 rounded-lg text-sm" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }} />
                <input placeholder="Storage (MB)" type="number" min={1} value={newTier.storage_mb || ''} onChange={e => setNewTier({ ...newTier, storage_mb: parseInt(e.target.value) || 0 })}
                  className="px-3 py-2 rounded-lg text-sm" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }} />
                <input placeholder="Price (KES)" type="number" min={0} value={newTier.price_kes || ''} onChange={e => setNewTier({ ...newTier, price_kes: parseInt(e.target.value) || 0 })}
                  className="px-3 py-2 rounded-lg text-sm" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }} />
              </div>
              <div className="flex gap-2">
                <button onClick={handleCreateTier} className="px-4 py-2 rounded-lg text-sm font-semibold"
                  style={{ background: '#D4AF37', color: '#080810' }}>Save Tier</button>
                <button onClick={() => setShowNewTier(false)} className="px-4 py-2 rounded-lg text-sm"
                  style={{ color: 'rgba(255,255,255,0.4)' }}>Cancel</button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {tiers.map((tier) => (
              <div key={tier.id} className="rounded-xl p-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-lg font-black" style={{ color: '#D4AF37' }}>{tier.name}</p>
                  {tier.is_active === false && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: 'rgba(239,68,68,0.12)', color: '#EF4444' }}>Inactive</span>
                  )}
                </div>
                <p className="text-2xl font-black mt-2" style={{ color: '#fff' }}>{formatMB(tier.storage_mb)}</p>
                <p className="text-sm mt-1" style={{ color: 'rgba(255,255,255,0.4)' }}>KES {tier.price_kes.toLocaleString()}</p>
                <p className="text-xs mt-2" style={{ color: 'rgba(255,255,255,0.3)' }}>Added to the 10 GB base allowance</p>
                <button onClick={() => handleDeleteTier(tier.id)}
                  className="mt-3 text-xs px-3 py-1 rounded-lg"
                  style={{ color: '#EF4444', background: 'rgba(239,68,68,0.1)' }}>
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Purchases / Assignments Tab */}
      {activeTab === 'purchases' && (
        <div className="rounded-xl overflow-x-auto" style={{ border: '1px solid rgba(255,255,255,0.06)' }}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.03)' }}>
                <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Date</th>
                <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Photographer</th>
                <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Tier</th>
                <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Storage</th>
                <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Amount</th>
                <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>M-Pesa</th>
                <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((p) => (
                <tr key={p.id} style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                  <td className="px-4 py-3" style={{ color: 'rgba(255,255,255,0.6)' }}>{new Date(p.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3 font-semibold" style={{ color: '#fff' }}>{p.admin_name || 'Unknown'}</td>
                  <td className="px-4 py-3" style={{ color: 'rgba(255,255,255,0.65)' }}>{p.tier_name || '-'}</td>
                  <td className="px-4 py-3" style={{ color: '#10B981' }}>+{formatMB(p.storage_mb)}</td>
                  <td className="px-4 py-3" style={{ color: '#D4AF37' }}>KES {Number(p.amount_kes || 0).toLocaleString()}</td>
                  <td className="px-4 py-3" style={{ color: 'rgba(255,255,255,0.4)' }}>{p.mpesa_receipt || '-'}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-1 rounded-lg text-xs font-semibold"
                      style={{
                        background: p.status === 'completed' ? 'rgba(16,185,129,0.15)' : p.status === 'pending' ? 'rgba(245,158,11,0.15)' : 'rgba(239,68,68,0.15)',
                        color: p.status === 'completed' ? '#10B981' : p.status === 'pending' ? '#F59E0B' : '#EF4444',
                      }}>
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))}
              {purchases.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm" style={{ color: 'rgba(255,255,255,0.35)' }}>
                    No tier assignments yet. Use the Distribute tab to assign a plan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Distribute Tab */}
      {activeTab === 'allocate' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-4">
          <div className="rounded-xl p-5 space-y-5" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
            <div>
              <h2 className="text-base font-bold" style={{ color: '#fff' }}>Distribute a storage tier</h2>
              <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.4)' }}>
                Start from the base allowance, then set or add a tier allowance for the selected photographer.
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold block mb-2" style={{ color: 'rgba(255,255,255,0.4)' }}>Photographer</label>
              <select value={selectedAdmin} onChange={e => setSelectedAdmin(e.target.value)}
                className="w-full px-4 py-3 rounded-xl text-sm"
                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }}>
                <option value="">Choose a photographer...</option>
                {photographers.map(p => (
                  <option key={p.admin_id} value={p.admin_id}>
                    {p.admin_name} - {formatMB(p.used_mb)} / {formatMB(p.total_storage_mb)} used ({p.tier_name || 'Free'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold block mb-2" style={{ color: 'rgba(255,255,255,0.4)' }}>Distribution mode</label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ['set', 'Set tier', 'Replace current tier'],
                  ['add', 'Add tier', 'Stack on current tier'],
                  ['reset', 'Reset', 'Back to free base'],
                ] as const).map(([value, title, hint]) => (
                  <button key={value} type="button" onClick={() => setMode(value)}
                    className="rounded-xl p-3 text-left transition-colors"
                    style={{
                      background: mode === value ? 'rgba(212,175,55,0.14)' : 'rgba(255,255,255,0.03)',
                      border: `1px solid ${mode === value ? 'rgba(212,175,55,0.45)' : 'rgba(255,255,255,0.07)'}`,
                    }}>
                    <p className="text-sm font-semibold" style={{ color: mode === value ? '#D4AF37' : '#fff' }}>{title}</p>
                    <p className="text-[11px] mt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>{hint}</p>
                  </button>
                ))}
              </div>
            </div>

            {mode !== 'reset' && (
              <>
                <div>
                  <label className="text-xs font-semibold block mb-2" style={{ color: 'rgba(255,255,255,0.4)' }}>Storage tier</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {activeTiers.map(tier => (
                      <button key={tier.id} type="button" onClick={() => setSelectedTier(tier.id)}
                        className="rounded-xl p-3 text-left transition-colors"
                        style={{
                          background: selectedTier === tier.id ? 'rgba(212,175,55,0.16)' : 'rgba(255,255,255,0.03)',
                          border: `1px solid ${selectedTier === tier.id ? 'rgba(212,175,55,0.55)' : 'rgba(255,255,255,0.07)'}`,
                        }}>
                        <p className="text-sm font-black" style={{ color: '#D4AF37' }}>{tier.name}</p>
                        <p className="text-xs mt-1" style={{ color: '#fff' }}>{formatMB(tier.storage_mb)}</p>
                        <p className="text-[11px] mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>KES {tier.price_kes.toLocaleString()}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-semibold block mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>Amount (KES)</label>
                    <input type="number" min={0} placeholder="Tier price"
                      value={amountKes} onChange={e => setAmountKes(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg text-sm"
                      style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }} />
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>M-Pesa receipt</label>
                    <input type="text" placeholder="Optional"
                      value={mpesaReceipt} onChange={e => setMpesaReceipt(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg text-sm"
                      style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }} />
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>Phone number</label>
                    <input type="text" placeholder="Optional"
                      value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg text-sm"
                      style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }} />
                  </div>
                </div>
              </>
            )}

            <button onClick={handleAssign} disabled={allocating || !selectedAdmin || (mode !== 'reset' && !selectedTier)}
              className="w-full px-4 py-3 rounded-xl text-sm font-bold disabled:opacity-30"
              style={{ background: '#D4AF37', color: '#080810' }}>
              {allocating ? 'Distributing...' : mode === 'reset' ? 'Reset to Free Base' : mode === 'add' ? 'Add Tier Allowance' : 'Set Tier Allowance'}
            </button>
          </div>

          <div className="rounded-xl p-5 space-y-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
            <h2 className="text-base font-bold" style={{ color: '#fff' }}>Current plan</h2>
            {!selectedPhotographer ? (
              <p className="text-sm" style={{ color: 'rgba(255,255,255,0.35)' }}>
                Select a photographer to preview their current cloud storage plan before distributing a tier.
              </p>
            ) : (
              <>
                <div>
                  <p className="text-lg font-black" style={{ color: '#fff' }}>{selectedPhotographer.admin_name}</p>
                  <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{selectedPhotographer.email}</p>
                </div>
                <div className="rounded-xl p-4" style={{ background: 'rgba(212,175,55,0.08)', border: '1px solid rgba(212,175,55,0.2)' }}>
                  <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'rgba(255,255,255,0.4)' }}>Active tier</p>
                  <p className="text-2xl font-black mt-1" style={{ color: '#D4AF37' }}>{selectedPhotographer.tier_name || 'Free'}</p>
                  <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.45)' }}>
                    {formatMB(selectedPhotographer.total_storage_mb)} total ({formatMB(selectedPhotographer.base_storage_mb)} base
                    {selectedPhotographer.extra_storage_mb > 0 ? ` + ${formatMB(selectedPhotographer.extra_storage_mb)} tier` : ''})
                  </p>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span style={{ color: 'rgba(255,255,255,0.45)' }}>Cloud usage</span>
                    <span style={{ color: '#fff' }}>{formatBytes(selectedPhotographer.used_bytes)} / {formatMB(selectedPhotographer.total_storage_mb)}</span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.1)' }}>
                    <div className="h-full rounded-full" style={{
                      width: `${Math.min(Math.max(selectedPhotographer.usage_percent, 0), 100)}%`,
                      background: selectedPhotographer.usage_percent >= 100 ? '#EF4444' : selectedPhotographer.usage_percent > 80 ? '#F59E0B' : '#10B981',
                    }} />
                  </div>
                  <p className="text-xs mt-1.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
                    {Number(selectedPhotographer.usage_percent || 0).toFixed(1)}% used &middot; {selectedPhotographer.photo_count.toLocaleString()} photos &middot; {selectedPhotographer.video_count.toLocaleString()} videos
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Pool Capacity Tab */}
      {activeTab === 'pool' && (
        <div className="space-y-4">
          <div className="rounded-xl p-5 space-y-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
            <div>
              <h2 className="text-base font-bold" style={{ color: '#fff' }}>Platform storage pool</h2>
              <p className="text-sm mt-1" style={{ color: 'rgba(255,255,255,0.4)' }}>
                Hard ceiling across every photographer allocation. Once allocated + held reaches capacity,
                new tier allocations are rejected until space frees up.
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                ['Capacity', pool ? formatBytes(pool.capacity_bytes) : '—', '#D4AF37'],
                ['Allocated', pool ? formatBytes(pool.allocated_bytes) : '—', '#8B5CF6'],
                ['Used', pool ? formatBytes(pool.used_bytes) : '—', '#F59E0B'],
                ['Available', pool ? formatBytes(pool.available_bytes) : '—', '#10B981'],
              ].map(([label, value, color]) => (
                <div key={label} className="rounded-xl p-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <p className="text-xs font-semibold" style={{ color: 'rgba(255,255,255,0.4)' }}>{label}</p>
                  <p className="text-xl font-black mt-1" style={{ color }}>{value}</p>
                </div>
              ))}
            </div>

            {pool && (
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span style={{ color: 'rgba(255,255,255,0.45)' }}>
                    Allocated {formatBytes(pool.allocated_bytes)}
                    {pool.held_bytes > 0 ? ` + ${formatBytes(pool.held_bytes)} held by pending orders` : ''}
                  </span>
                  <span style={{ color: '#fff' }}>
                    {pool.capacity_bytes > 0
                      ? `${(((pool.allocated_bytes + pool.held_bytes) / pool.capacity_bytes) * 100).toFixed(1)}%`
                      : 'unenforced'}
                  </span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.1)' }}>
                  <div className="h-full rounded-full" style={{
                    width: `${pool.capacity_bytes > 0 ? Math.min(((pool.allocated_bytes + pool.held_bytes) / pool.capacity_bytes) * 100, 100) : 0}%`,
                    background: pool.capacity_bytes > 0 && (pool.allocated_bytes + pool.held_bytes) / pool.capacity_bytes >= 0.95
                      ? '#EF4444'
                      : pool.capacity_bytes > 0 && (pool.allocated_bytes + pool.held_bytes) / pool.capacity_bytes >= 0.8
                        ? '#F59E0B' : '#10B981',
                  }} />
                </div>
                <p className="text-xs mt-1.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
                  {pool.enforcement ? 'Enforcement on — allocations stop at the ceiling.' : 'Enforcement off — capacity is 0, so nothing is capped.'}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>Pool capacity (GB)</label>
                <input type="number" min={0} step="1" value={poolGb} onChange={e => setPoolGb(e.target.value)}
                  className="w-40 px-3 py-2.5 rounded-lg text-sm"
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }} />
              </div>
              <button onClick={handleSavePool} disabled={savingPool}
                className="px-4 py-2.5 rounded-xl text-sm font-bold disabled:opacity-40"
                style={{ background: '#D4AF37', color: '#080810' }}>
                {savingPool ? 'Saving...' : 'Save capacity'}
              </button>
              <button onClick={handleReconcile} disabled={reconciling}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-40"
                style={{ background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.7)', border: '1px solid rgba(255,255,255,0.08)' }}>
                {reconciling ? 'Reconciling...' : 'Reconcile usage'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alerts Tab */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          {alerts.length === 0 ? (
            <div className="rounded-xl px-4 py-10 text-center" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <p className="text-sm" style={{ color: 'rgba(255,255,255,0.4)' }}>No unacknowledged storage alerts.</p>
            </div>
          ) : (
            <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.06)' }}>
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.03)' }}>
                    <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Kind</th>
                    <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Message</th>
                    <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Photographer</th>
                    <th className="text-left px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Raised</th>
                    <th className="text-right px-4 py-3 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {alerts.map((a) => (
                    <tr key={a.id} style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 rounded-lg text-xs font-semibold capitalize"
                          style={{ background: 'rgba(245,158,11,0.14)', color: '#F59E0B' }}>
                          {String(a.kind || 'alert').replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3" style={{ color: 'rgba(255,255,255,0.75)' }}>{a.message}</td>
                      <td className="px-4 py-3" style={{ color: 'rgba(255,255,255,0.5)' }}>{a.photographer_email || '—'}</td>
                      <td className="px-4 py-3 text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>
                        {a.created_at ? new Date(a.created_at).toLocaleString('en-KE') : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => handleAckAlert(a.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                          style={{ background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.7)', border: '1px solid rgba(255,255,255,0.1)' }}>
                          Acknowledge
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
