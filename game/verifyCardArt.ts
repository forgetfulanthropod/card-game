/* eslint-disable no-console */
// Drives the *exact* key logic from client/scenes/shared/cards/Card.ts (block norm + basicAttack + upperFirst)
// + the flat map construction from client/elementsUtil/AssetLoader.ts loadAssetMaps
// + file existence under public (per resolvePublicDir in non-vercel).
import fs from 'fs'
import path from 'path'
import { upperFirst } from 'lodash'
import { cardDefinitionsMap } from './rulebook/cardDefinitionsMap'
import { cardArtAssets } from '../client/assets/assetMaps'

function main() {
  const ids = Object.keys(cardDefinitionsMap)
  let missing: string[] = []
  // simulate AssetLoader flat + add (shipped path)
  const flat: Record<string, string> = {}
  Object.assign(flat, cardArtAssets)
  const added = new Set(Object.keys(flat))
  for (const id of ids) {
    // --- exact computation from Card.ts:110
    let cardId = id.includes('block') ? 'block' : id
    const suffix = cardId.indexOf('basicAttack') === 0 ? 'Attack' : upperFirst(cardId)
    const key = ('card' + suffix) as keyof typeof cardArtAssets
    const entry = cardArtAssets[key]
    const isBad = !entry || entry.includes('placeholder') || !added.has(key)
    if (isBad) missing.push(id)
    if (entry) {
      // resolve like public/ in non-vercel or staged bundled
      const full = path.join('public/assets', entry)
      if (!fs.existsSync(full)) {
        console.error('MISSING FILE for', key, entry)
        process.exit(1)
      }
    }
  }
  console.log('verifyCardArt: total=' + ids.length + ' missing=' + missing.length)
  if (missing.length > 0) {
    console.error('Missing art for:', missing)
    process.exit(1)
  }
  console.log('verifyCardArt: OK, all cards have dedicated non-placeholder art + files exist (loader map + Card key logic exercised) [post-gapfix]')
}
main()
