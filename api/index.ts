// @ts-nocheck
/**
 * Vercel serverless entry.
 *
 * Static UI/assets are served from `public/` (vercel.json outputDirectory).
 * This function only handles dynamic routes: POST /api and /media-proxy/*.
 * The prebuilt Express app lives in vercel-server.js (copied from builds/server.js
 * during buildCommand).
 */
const mod = require('../vercel-server.js')
const app = mod && mod.default ? mod.default : mod
export default app
