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
  // scene spec for dual axes: animal + baked title + action to ensure match + style
  const spec: Record<string, {animal: string, bakedTitle: string, actionScene: string}> = {
    berserk: { animal: 'wolverine', bakedTitle: 'BERSERK', actionScene: 'fierce rogue in red berserk rage aura, daggers and axe, dynamic pose, self-buff' },
    bodySlam: { animal: 'armadillo', bakedTitle: 'SHIELD BASH', actionScene: 'stocky armadillo cleric slamming with golden shield, block energy burst, slam attack' },
    burnIncense: { animal: 'panda', bakedTitle: 'BURN INCENSE', actionScene: 'wise panda cleric burning incense censer, smoke and energy, discard utility, calm forest' },
    catchTheKnife: { animal: 'fox', bakedTitle: 'CATCH THE KNIFE', actionScene: 'agile fox rogue catching flying knife mid-air with paw, counter, brittle effect, dynamic' },
    cleave: { animal: 'boar', bakedTitle: 'CLEAVE', actionScene: 'armored boar knight cleaving with huge blade vs multiple enemies, aggressive stance, whirlwind' }
  }
  const s = spec[id] || { animal: 'badger', bakedTitle: name.toUpperCase(), actionScene: `${name} ${cls} ${target} ${actions}` }
  const scene = `${cls} ${s.actionScene}`
  return `use the style from Patient Ambush with different anthropomorphized animals, whimsical cartoon illustration, cute anthropomorphized animals, fantasy forest clearing, hooded figures, vibrant colors, detailed action scene. For card ${s.bakedTitle} (${cls}): ${s.animal} ${scene}`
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
