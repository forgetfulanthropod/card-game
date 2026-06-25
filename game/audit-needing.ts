/* eslint-disable no-console */
import fs from 'fs'
import path from 'path'
import { cardArtAssets } from '../client/assets/assetMaps'
import { cardDefinitionsMap } from './rulebook/cardDefinitionsMap'
import { computeCardArtKey } from 'shared/cardArtKey'

const SCRATCH = '/tmp/grok-goal-9c1f601652ec/implementer'
const genericBases = new Set(['basicAttack.webp', 'Basic Block.webp', 'placeholder.webp'])

const needing: string[] = []
const reasons: Record<string, string> = {}

for (const id of Object.keys(cardDefinitionsMap)) {
  const key = computeCardArtKey(id)
  const entry = (cardArtAssets as any)[key] as string | undefined
  if (!entry) {
    needing.push(id)
    reasons[id] = 'no-entry-in-map'
    continue
  }
  const base = entry.split('/').pop() || ''
  const isGeneric = genericBases.has(base) || entry.includes('placeholder') || entry.includes('basicAttack')
  if (isGeneric) {
    needing.push(id)
    reasons[id] = 'uses-generic:' + base
  }
}

needing.sort()
const outList = path.join(SCRATCH, 'cards-needing-match.txt')
fs.writeFileSync(outList, needing.join('\n') + '\n')
const detailLines = ['id\treason\tartKey\tmapPath']
needing.forEach(id => {
  const k = computeCardArtKey(id)
  const p = (cardArtAssets as any)[k] || ''
  detailLines.push(`${id}\t${reasons[id]}\t${k}\t${p}`)
})
fs.writeFileSync(path.join(SCRATCH, 'cards-needing-match-detail.txt'), detailLines.join('\n') + '\n')

console.log('CARDS_NEEDING_DEDICATED_ART_COUNT:', needing.length)
console.log('LIST_WRITTEN_TO:', outList)
console.log('SAMPLE_IDS:', needing.slice(0, 8).join(', '))
