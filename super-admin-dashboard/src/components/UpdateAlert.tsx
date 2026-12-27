'use client';

import { useEffect, useState } from 'react';

interface VersionInfo {
  current: string;
  channel: string;
  latest: string;
  updateAvailable: boolean;
  releaseUrl: string | null;
}

export function UpdateAlert() {
  const [info, setInfo] = useState<VersionInfo | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/picpeak/updates', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (active && typeof data?.current === 'string') setInfo(data);
      } catch {
        // Alert is best-effort; the dashboard keeps working without it.
      }
    };
    load();
    const timer = setInterval(load, 30 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  if (!info) return null;

  if (!info.updateAvailable) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-white/5 px-4 py-2.5 text-xs"
        style={{ background: '#111118', color: 'rgba(255,255,255,0.45)' }}>
        <span className="w-2 h-2 rounded-full bg-green-400" />
        Platform build v{info.current} is up to date ({info.channel} channel)
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 border"
      style={{ background: 'rgba(255,159,10,0.08)', borderColor: 'rgba(255,159,10,0.3)' }}>
      <div className="flex items-center gap-3">
        <span className="text-xl">⚠️</span>
        <div>
          <p className="text-sm font-black" style={{ color: '#FF9F0A' }}>
            Platform update available: v{info.latest}
          </p>
          <p className="text-xs text-gray-400">
            Running v{info.current} ({info.channel} channel)
          </p>
        </div>
      </div>
      {info.releaseUrl && (
        <a href={info.releaseUrl} target="_blank" rel="noopener noreferrer"
          className="px-4 py-2 rounded-xl text-xs font-bold"
          style={{ background: '#D4AF37', color: '#080810' }}>
          View release notes →
        </a>
      )}
    </div>
  );
}
