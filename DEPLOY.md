# Vercel deployment

## Architecture (hybrid)

| Path | Served by |
|------|-----------|
| `/`, `/assets/*`, static files | Vercel CDN (`outputDirectory: public`) |
| `POST /api` | Serverless function (`api/index.ts` → Express in `vercel-server.js`) |
| `/media-proxy/*` | Same serverless function |

This avoids packing ~200MB of card assets into the lambda (previous `includeFiles: api/bundled-public/**` caused deploy failures).

## Prerequisites

1. Vercel project linked (`.vercel/project.json` already has `projectId` + `orgId`).
2. A valid personal token from https://vercel.com/account/tokens

## Local CLI deploy

```bash
# One-time (opens browser)
export PATH="$(pwd)/node_modules/.bin:$PATH"
vercel login

# Preview
pnpm run deploy

# Production
pnpm run deploy:prod
```

Or with a token (no interactive login):

```bash
export VERCEL_TOKEN=vca_...
export VERCEL_ORG_ID=team_4eEeycykHZtxihW1m3pKMHWs
export VERCEL_PROJECT_ID=prj_qiE1OA425mkQnzJSdxDR5IfMLTwM
pnpm run build && cp -f builds/server.js vercel-server.js
vercel deploy --prod --token="$VERCEL_TOKEN"
```

## GitHub Actions deploy

Secrets on `forgetfulanthropod/card-game`:

| Secret | Status |
|--------|--------|
| `VERCEL_ORG_ID` | set (`team_4eEeycykHZtxihW1m3pKMHWs`) |
| `VERCEL_PROJECT_ID` | set (`prj_qiE1OA425mkQnzJSdxDR5IfMLTwM`) |
| `VERCEL_TOKEN` | **you must set** |

```bash
# Create token at https://vercel.com/account/tokens then:
gh secret set VERCEL_TOKEN --repo forgetfulanthropod/card-game
gh workflow run "Vercel deploy" --repo forgetfulanthropod/card-game
```

## Git integration

Pushes to `main` also trigger Vercel’s GitHub app. If those fail instantly with no logs, common causes:

1. **Expired CLI token** (local) — re-run `vercel login`
2. **Commit author not on the Vercel team** — invite the Git author / link GitHub email in Vercel
3. **Dashboard build overrides** — Project Settings → clear overridden install/build commands so `vercel.json` is used
4. **Package size** — `.vercelignore` already drops heavy maps/videos/source maps

## Local production build check

```bash
pnpm run build && cp -f builds/server.js vercel-server.js
# optional if logged in:
pnpm run vercel:build
```

## Notes

- Socket.io realtime is local-only; production uses `POST /api` + gamestate in the response.
- Simple JSON DB under serverless is ephemeral — fine for demos, not durable multi-instance prod.
- `card-game.vercel.app` currently serves a different Next app (“Our Private Game”); this project’s URLs look like `*.vercel.app` under the `forgetfulanthropods-projects` team.
