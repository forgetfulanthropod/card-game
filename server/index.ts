import type { Application } from 'express'
import express from 'express'
import path from 'path'
import fs from 'fs'
import { resolvePublicDir } from './resolvePublicDir'
import { setGlobalRandomSeed } from 'game'
import cors from 'cors'
import { mountSocketServer } from './IO'
import { buildInfo } from './build'
import { api } from './api'
import { getGamestate } from './db'

// Ensure logger is initialized (sets global.logger)
import './types'

// No .env, no dotenv. All config hardcoded for simplicity (json storage, no external db server)
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3456
const LOG_LEVEL = process.env.LOG_LEVEL || 'info'
const FIXED_SEED = process.env.FIXED_SEED === 'true'
const DEV_STATIC_ASSETS = true // always serve for easy local run

const app: Application = express()

// setup express
app.use(cors())
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// HTTP API endpoint for serverless environments (Vercel) where socket.io is unavailable.
// Client falls back to POST /api when sockets are not connected.
// Returns action result + gamestate (when userId present) so UI can sync without 'update' events.
app.post('/api', async (req, res) => {
  try {
    const { method, userId, ...args } = req.body ?? {}
    const result = await api(method, args, userId)
    if (userId) {
      try {
        const gs = await getGamestate(userId)
        if (gs) {
          ;(result as any).gamestate = gs
        }
      } catch {}
    }
    res.json(result)
  } catch (e: any) {
    res.status(500).json({ status: 'error', message: e?.message || 'api error' })
  }
})

// Proxy CDN assets for local dev (browser CORS blocks direct media.kaijucards.io fetches)
app.use('/media-proxy', async (req, res) => {
    const remotePath = req.url.replace(/^\//, '')
    if (!remotePath) {
        res.status(400).end('missing path')
        return
    }
    const url = `https://media.kaijucards.io/${remotePath}`
    try {
        const response = await fetch(url)
        if (!response.ok) {
            res.status(response.status).end()
            return
        }
        const contentType = response.headers.get('content-type')
        if (contentType) res.setHeader('Content-Type', contentType)
        res.setHeader('Cache-Control', 'public, max-age=86400')
        res.send(Buffer.from(await response.arrayBuffer()))
    } catch (e) {
        logger.warn(`media proxy failed for ${url}`, e)
        res.status(502).end()
    }
})

// Serve static assets from disk when present (local + optional Vercel fallback).
// On Vercel primary static serving is via CDN (vercel.json outputDirectory=public);
// the serverless package no longer embeds 200MB+ of assets, which broke deploys.
if (DEV_STATIC_ASSETS) {
    const publicDir = resolvePublicDir()
    const mount = fs.existsSync(publicDir)
    if (mount) {
      const assetsDir = path.join(publicDir, 'assets')
      app.use(
          '/assets',
          express.static(assetsDir, {
              extensions: ['.atlas', '.txt'],
              maxAge: '1d',
          })
      )
      app.use(
          '/',
          express.static(publicDir, {
              extensions: ['.atlas', '.txt'],
              setHeaders: (res, filePath) => {
                  if (filePath.endsWith('.js') || filePath.endsWith('.css') || filePath.endsWith('.html')) {
                      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
                      res.setHeader('Pragma', 'no-cache')
                      res.setHeader('Expires', '0')
                  }
              },
          })
      )
    } else if (process.env.VERCEL) {
      logger.info('Vercel: no colocated public dir; static served by CDN (outputDirectory)')
    }
}

// logger setup
logger.transports.forEach(transport => {
    transport.level = LOG_LEVEL
})
logger.info(`LOG LEVEL: ${LOG_LEVEL}`)

// set global seed
if (FIXED_SEED) {
    logger.info('NOTE: USING FIXED SEED')
    setGlobalRandomSeed('seedThree')
}

// For Vercel serverless: export the app (HTTP works, Socket.io has limitations)
// For local/DO: start the server with sockets
if (require.main === module && !process.env.VERCEL) {
    const port = PORT
    const server = app.listen(port, function () {
        logger.info(`Serving on http://localhost:${port}`)
    })

    // everything handled from socketio
    mountSocketServer(server, '')

    logger.info(`the server started with ${JSON.stringify(buildInfo)}`)
}

// Export for Vercel / serverless environments.
// (We only use `export default` to avoid esbuild's "commonjs-variable-in-esm" warning.
//  The local dev path uses `require.main === module` and does not need module.exports.)
export default app
