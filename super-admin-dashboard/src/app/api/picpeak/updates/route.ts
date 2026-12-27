import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// The PicPeak backend is reachable on the compose network by service name.
export async function GET() {
  const base = (process.env.PICPEAK_BACKEND_URL || 'http://backend:3000').replace(/\/+$/, '');
  try {
    const res = await fetch(`${base}/api/epix/public/version`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return NextResponse.json({ error: 'Backend unavailable' }, { status: 502 });
    }
    const data = await res.json();
    return NextResponse.json(data);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Backend unavailable' },
      { status: 502 }
    );
  }
}
