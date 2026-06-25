/* eslint-disable no-console */
import fs from 'fs'
import path from 'path'
import { cardArtAssets } from '../client/assets/assetMaps'
import { cardDefinitionsMap } from './rulebook/cardDefinitionsMap'
import { computeCardArtKey } from 'shared/cardArtKey'
import { buildCardArtPrompt } from './scripts/buildCardArtPrompt'

const SCRATCH = '/tmp/grok-goal-9c1f601652ec/implementer'
const genericBases = ['basicAttack.webp', 'Basic Block.webp', 'placeholder.webp']

const lines: string[] = []
let placeholderCount = 0
let nonSharedPlaceholder = 0
const nonSharedCards: string[] = []

for (const id of Object.keys(cardDefinitionsMap)) {
  const key = computeCardArtKey(id)
  const entry = (cardArtAssets as any)[key] as string | undefined
  const isPlaceholder = !entry || typeof entry !== 'string' || entry.includes('placeholder') || genericBases.some(b => entry.includes(b))
  const rel = entry || ''
  const full = path.join('public/assets', rel)
  const fileExists = !!entry && fs.existsSync(full)
  const base = rel.split('/').pop() || ''
  const isSharedGeneric = genericBases.some(b => base.includes(b.replace('.webp','')) || base === 'basicAttack.webp' || base === 'Basic Block.webp')
  lines.push(`${id} -> ${key} -> ${rel} (exists:${fileExists} placeholder:${isPlaceholder})`)
  if (isPlaceholder) {
    placeholderCount++
    if (!isSharedGeneric) {
      nonSharedPlaceholder++
      nonSharedCards.push(id)
    }
  }
}

const out = path.join(SCRATCH, 'art-key-exercise.txt')
const report = [
  'ART KEY EXERCISE (real shipped compute + maps + defs)',
  `Total CardIds: ${Object.keys(cardDefinitionsMap).length}`,
  `Placeholder or generic entries: ${placeholderCount}`,
  `Non-shared (should be 0): ${nonSharedPlaceholder}`,
  `Non-shared cards: ${nonSharedCards.join(', ') || 'none'}`,
  '',
  ...lines,
  '',
  nonSharedPlaceholder === 0 ? 'EXERCISE SUCCESS: 0 non-shared placeholders' : 'EXERCISE FAIL'
].join('\n')

fs.writeFileSync(out, report)
console.log('EXERCISE_WRITTEN:', out)
console.log('NON_SHARED_PLACEHOLDERS:', nonSharedPlaceholder)
console.log('REPORT_TAIL:')
console.log(lines.slice(-5).join('\n'))
// exercise the prompt helper as per strategy
console.log('PROMPT_SAMPLE:', buildCardArtPrompt('berserk').slice(0,80))
