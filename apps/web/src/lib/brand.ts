import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import { brandFromEnv, readableOn, type Brand } from '@zopf/shared';
import { serverApi } from '@/lib/api';

/** Branding of this installation, read from the environment as static baseline. */
export function getBrand(): Brand {
  return brandFromEnv(process.env);
}

/** Resolves dynamic branding from database via backend API with fallback to environment. */
export async function getDynamicBrand(): Promise<Brand> {
  try {
    const res = await serverApi<Brand>('/api/v1/public/brand');
    if (res.status === 200 && res.data) {
      return res.data;
    }
  } catch {
    // Fall back to environment configuration
  }
  return brandFromEnv(process.env);
}

/** CSS custom properties for the root element; Tailwind's brand colours point at them (globals.css). */
export function brandStyle(brand: Brand): Record<string, string> {
  return {
    '--brand-primary': brand.primary,
    '--brand-secondary': brand.secondary,
    '--brand-on-primary': readableOn(brand.primary),
    '--brand-on-secondary': readableOn(brand.secondary),
  };
}

/** Folder with an own logo.svg / logo.png / favicon.ico (mounted volume or local fallback). */
export function brandingDir(): string {
  const envDir = process.env.BRANDING_DIR?.trim();
  if (envDir && fs.existsSync(envDir)) return envDir;
  if (fs.existsSync('/branding')) return '/branding';

  const cwd = process.cwd();
  const localCandidates = [path.resolve(cwd, 'branding'), path.resolve(cwd, '../../branding'), path.resolve(cwd, '../branding')];
  for (const dir of localCandidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return envDir || '/branding';
}
