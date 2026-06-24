/* eslint-disable no-console */
/**
 * Repoint one surplus colliding key to an unused-md5 jpg path.
 * Run with: RUN_TESTS=yes npx esbuild-runner game/scripts/repointDuplicateCardArt.ts
 * It writes a one-line plan to {SCRATCH}/repoint-plan.json
 * Then the caller (agent) applies it with search_replace on assetMaps.ts (this turn)
 * Appends record to {SCRATCH}/fill-progress.txt after apply.
 */
import fs from 'fs'
import path from 'path'
import { createHash } from 'crypto'

const SCRATCH = '/tmp/grok-goal-fdcc49697b0c/implementer'
const ASSET_MAPS = 'client/assets/assetMaps.ts'
const ART_DIR = 'public/assets/cards/Card PNG Breakdown/Card Art'

function md5File(full: string): string {
  return createHash('md5').update(fs.readFileSync(full)).digest('hex')
}

function main() {
  const src = fs.readFileSync(ASSET_MAPS, 'utf8')
  const re = / (card[A-Za-z0-9]+):\s*["'"'"'"'"]([^"'"'"'"'"]+)["'"'"'"'"]/g
  let m: RegExpExecArray | null
  const entries: Array<{key: string, path: string}> = []
  while ((m = re.exec(src))) {
    const k = m[1], p = m[2]
    if (k.startsWith('card') && !k.match(/Owner|Type|Placeholder/) && p && p.startsWith('cards/')) {
      entries.push({key: k, path: p})
    }
  }

  const byMd5 = new Map<string, string[]>()
  entries.forEach(e => {
    const full = path.join('public/assets', e.path)
    if (fs.existsSync(full)) {
      const h = md5File(full)
      if (!byMd5.has(h)) byMd5.set(h, [])
      byMd5.get(h)!.push(e.key)
    }
  })

  const surplusKeys: string[] = []
  for (const [h, keys] of byMd5) {
    if (keys.length > 1) {
      // keep the first, surplus the rest
      surplusKeys.push(...keys.slice(1))
    }
  }

  if (surplusKeys.length === 0) {
    console.log('No surplus keys')
    process.exit(0)
  }

  // find unused md5 jpgs (jpgs whose md5 not in byMd5)
  const usedMd5s = new Set(byMd5.keys())
  const allJpgs = fs.readdirSync(ART_DIR).filter(f => f.endsWith('.jpg'))
  const unused: Array<{path: string, md5: string}> = []
  allJpgs.forEach(f => {
    const rel = 'cards/Card PNG Breakdown/Card Art/' + f
    const full = path.join('public/assets', rel)
    const h = md5File(full)
    if (!usedMd5s.has(h)) {
      unused.push({path: rel, md5: h})
    }
  })

  if (unused.length === 0) {
    console.log('No unused md5 jpgs left')
    console.log('REMAINING_SURPLUS=' + surplusKeys.length)
    process.exit(2)
  }

  // pick one surplus, one unused
  const key = surplusKeys[0]
  const donor = unused[0]

  // find current path for key
  const cur = entries.find(e => e.key === key)!
  const oldPath = cur.path
  const newPath = donor.path

  const plan = { key, oldPath, newPath, md5: donor.md5 }
  fs.writeFileSync(path.join(SCRATCH, 'repoint-plan.json'), JSON.stringify(plan, null, 2))
  console.log('PLAN:', JSON.stringify(plan))
  console.log('Apply with search_replace on the exact line for this key in assetMaps.ts')
  process.exit(0)
}

main()
