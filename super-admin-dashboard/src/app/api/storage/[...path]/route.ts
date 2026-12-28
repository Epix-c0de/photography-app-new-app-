import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const BACKEND_BASE = (process.env.PICPEAK_BACKEND_URL || 'http://backend:3000').replace(/\/+$/, '');

async function proxy(req: NextRequest, context: { params: { path?: string[] } }) {
  const segments = (context.params?.path || []).map((segment) => encodeURIComponent(segment));
  const target = `${BACKEND_BASE}/api/epix/storage/${segments.join('/')}`;

  const headers: Record<string, string> = {};
  const authorization = req.headers.get('authorization');
  if (authorization) headers.Authorization = authorization;
  const contentType = req.headers.get('content-type');
  if (contentType) headers['Content-Type'] = contentType;

  const init: RequestInit = {
    method: req.method,
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  };

  if (!['GET', 'HEAD'].includes(req.method)) {
    const body = await req.text();
    if (body) init.body = body;
  }

  try {
    const res = await fetch(target, init);
    const text = await res.text();
    let data: unknown = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: text };
      }
    }
    return NextResponse.json(data, { status: res.status });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'PicPeak backend unavailable' },
      { status: 502 }
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
