import fs from 'fs/promises';
import path from 'path';
import { DEFAULT_LOGO_SVG } from '@zopf/shared';
import { brandingDir } from '@/lib/brand';

/**
 * /brand/logo, /brand/favicon and /brand/cause: the club's own files from the
 * branding folder (volume) or local fallbacks, otherwise the built-in default.
 */
const CANDIDATES: Record<string, { file: string; type: string }[]> = {
  logo: [
    { file: 'logo.png', type: 'image/png' },
    { file: 'cevi_illnau.png', type: 'image/png' },
    { file: 'logo.svg', type: 'image/svg+xml' },
  ],
  favicon: [
    { file: 'favicon.ico', type: 'image/x-icon' },
    { file: 'logo.png', type: 'image/png' },
    { file: 'cevi_illnau.png', type: 'image/png' },
    { file: 'logo.svg', type: 'image/svg+xml' },
  ],
  cause: [
    { file: 'cause.webp', type: 'image/webp' },
    { file: 'cause.jpg', type: 'image/jpeg' },
    { file: 'cause.jpeg', type: 'image/jpeg' },
    { file: 'cause.png', type: 'image/png' },
    { file: 'images/cause.webp', type: 'image/webp' },
    { file: 'images/cause.jpg', type: 'image/jpeg' },
    { file: 'images/cause.png', type: 'image/png' },
    { file: 'images/zopf-bakery.jpg', type: 'image/jpeg' },
  ],
};

export async function GET(_request: Request, { params }: { params: Promise<{ asset: string }> }) {
  const { asset } = await params;
  const candidates = CANDIDATES[asset];
  if (!candidates) return new Response('Not found', { status: 404 });

  const searchDirs = [
    brandingDir(),
    path.resolve(process.cwd(), 'branding'),
    path.resolve(process.cwd(), '../../branding'),
    path.resolve(process.cwd(), 'public'),
    path.resolve(process.cwd(), '..'),
    path.resolve(process.cwd(), '../..'),
  ];

  const headers = { 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' };
  for (const dir of searchDirs) {
    for (const { file, type } of candidates) {
      try {
        const body = await fs.readFile(path.join(dir, file));
        // An SVG may not run scripts when opened on its own.
        const extra: Record<string, string> =
          type === 'image/svg+xml' ? { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } : {};
        return new Response(new Uint8Array(body), { headers: { ...headers, ...extra, 'Content-Type': type } });
      } catch {
        // Not there: try next file or dir.
      }
    }
  }
  return new Response(DEFAULT_LOGO_SVG, { headers: { ...headers, 'Content-Type': 'image/svg+xml' } });
}
