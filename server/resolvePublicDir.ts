import fs from 'fs'
import path from 'path'

/**
 * Resolve public dir for express.static.
 *
 * On Vercel, static assets are served by the CDN from `public/` (outputDirectory).
 * The serverless function still mounts static as a fallback when a colocated
 * copy exists (legacy bundled-public or includeFiles), but the primary path is
 * CDN static + API-only function packaging (keeps the lambda under size limits).
 */
export function resolvePublicDir(): string {
  if (process.env.VERCEL) {
    const candidates = [
      path.join(__dirname, 'api', 'bundled-public'),
      path.join(__dirname, 'public'),
      path.join(process.cwd(), 'public'),
      path.join(process.cwd(), 'api', 'bundled-public'),
    ]
    for (const c of candidates) {
      if (fs.existsSync(c)) return c
    }
    // Prefer empty path that exists check fails for gracefully; CDN serves assets.
    return path.join(process.cwd(), 'public')
  }
  return path.join(process.cwd(), 'public')
}

