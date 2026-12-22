/** Small HTTP features both servers offer: the join QR code and music previews. */
import QRCode from 'qrcode';

export function renderJoinQr(url: string): Promise<string> {
  return QRCode.toString(url, { type: 'svg', margin: 1, color: { dark: '#0b1424', light: '#ffffff' } });
}

/** Deezer preview URLs expire, so they are looked up on demand and cached briefly. */
export const PREVIEW_CACHE_SECONDS = 30 * 60;
const previewCache = new Map<string, { url: string; expires: number }>();

export type PreviewResult = { status: 302; url: string } | { status: 400 | 404 | 502 };

export async function findPreview(id: string): Promise<PreviewResult> {
  if (!/^\d{1,15}$/.test(id)) return { status: 400 };
  const cached = previewCache.get(id);
  if (cached && cached.expires > Date.now()) return { status: 302, url: cached.url };
  try {
    const response = await fetch(`https://api.deezer.com/track/${id}`, { signal: AbortSignal.timeout(8000) });
    const track = (await response.json()) as { preview?: string };
    if (!track.preview?.startsWith('https://')) return { status: 404 };
    if (previewCache.size >= 1000) previewCache.clear();
    previewCache.set(id, { url: track.preview, expires: Date.now() + PREVIEW_CACHE_SECONDS * 1000 });
    return { status: 302, url: track.preview };
  } catch {
    return { status: 502 };
  }
}
