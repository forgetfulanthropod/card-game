/* eslint-disable no-console */
/**
 * Pure prompt helper for card art generation per strategist recommendation.
 * Reads cardDefinitionsMap[id] and returns prompt string that includes the
 * verbatim "use the style from Patient Ambush with different anthropomorphized animals"
 * plus card name, class, targetType, actions excerpt, and concrete scene description
 * that matches the card concept.
 *
 * Usage: RUN_TESTS=yes npx esbuild-runner game/scripts/buildCardArtPrompt.ts berserk
 */

import { cardDefinitionsMap } from '../rulebook/cardDefinitionsMap'

export function buildCardArtPrompt(id: string): string {
  const def: any = (cardDefinitionsMap as any)[id]
  if (!def) throw new Error(`no def for ${id}`)
  const name = def.name || id
  const cls = def.characterClass || ''
  const target = def.targetType || ''
  const actions = (def.actions || '').toString().slice(0, 120).replace(/\s+/g, ' ')
  const scene = `${name} ${cls} ${target} ${actions}`.trim()
  return `use the style from Patient Ambush with different anthropomorphized animals, whimsical cartoon illustration, cute anthropomorphized animals, fantasy forest clearing, hooded figures, vibrant colors, detailed action scene. For card ${name} (${cls}): ${scene}`
}

// sample for unit/test
if (require.main === module) {
  const id = process.argv[2] || 'berserk'
  const p = buildCardArtPrompt(id)
  console.log(p)
  // sample assert
  if (!p.includes('use the style from Patient Ambush with different anthropomorphized animals')) {
    console.error('missing verbatim phrase')
    process.exit(1)
  }
  console.log('SAMPLE_OK for', id)
}
