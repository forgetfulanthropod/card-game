/* eslint-disable no-console */
/**
 * Thin import-only checker per strategist recommendation and verification plan.
 * Imports the pure computeCardArtKey + real cardDefinitionsMap + cardArtAssets.
 * For every CardId:
 *   - compute key using the helper (exact Card.ts logic)
 *   - assert key present in cardArtAssets and not pointing to placeholder
 *   - assert the referenced file exists under public/assets/
 * Writes full covered/missing list to scratch/card-art-coverage.txt
 * Exits non-zero on any missing.
 * This is the exact step 1 of the plan's Verification plan.
 */
import fs from 'fs'
import path from 'path'
import { cardDefinitionsMap } from './rulebook/cardDefinitionsMap'
import { cardArtAssets } from '../client/assets/assetMaps'
import { computeCardArtKey } from 'shared/cardArtKey'  // thin checker uses the real helper (plan step 1) // edited this turn

const SCRATCH = process.env.SCRATCH || '/tmp/grok-goal-9c1f601652ec/implementer'

function main() {
  const ids = Object.keys(cardDefinitionsMap)
  const covered: string[] = []
  const missing: string[] = []

  for (const id of ids) {
    const key = computeCardArtKey(id)
    const entry = (cardArtAssets as any)[key]
    const isPlaceholder = !entry || typeof entry !== 'string' || entry.includes('placeholder')
    const rel = entry as string
    const full = path.join('public/assets', rel)
    const fileOk = typeof rel === 'string' && fs.existsSync(full)

    if (!isPlaceholder && fileOk) {
      covered.push(`${id} -> ${key}`)
    } else {
      missing.push(`${id} -> ${key}${isPlaceholder ? ' (missing-or-placeholder-entry)' : ''}${!fileOk ? ' (file-missing)' : ''}`)
    }
  }

  const out = path.join(SCRATCH, 'card-art-coverage.txt')
  const report = [
    'CARD ART COVERAGE REPORT',
    `Total CardIds: ${ids.length}`,
    `Covered (non-placeholder + file exists): ${covered.length}`,
    `Missing: ${missing.length}`,
    '',
    'COVERED:',
    ...covered,
    '',
    'MISSING:',
    ...missing,
    '',
    missing.length === 0 ? 'SUCCESS: 0 missing' : 'FAIL'
  ].join('\n')

  fs.writeFileSync(out, report)
  console.log(report)
  if (missing.length > 0) {
    process.exit(1)
  }
}

main()
