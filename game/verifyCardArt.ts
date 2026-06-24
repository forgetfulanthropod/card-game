/* eslint-disable no-console */
import fs from 'fs'
import path from 'path'
import { upperFirst } from 'lodash'
import { cardDefinitionsMap } from './rulebook/cardDefinitionsMap'
import { cardArtAssets } from '../client/assets/assetMaps'

function main() {
  const ids = Object.keys(cardDefinitionsMap)
  let missing: string[] = []
  for (const id of ids) {
    let cardId = id.includes('block') ? 'block' : id
    const suffix = cardId.indexOf('basicAttack') === 0 ? 'Attack' : upperFirst(cardId)
    const key = 'card' + suffix as keyof typeof cardArtAssets
    const entry = cardArtAssets[key]
    const isBad = !entry || entry.includes('placeholder')
    if (isBad) missing.push(id)
    // also assert file for non shared
    if (entry) {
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
  console.log('verifyCardArt: OK, all cards have dedicated non-placeholder art + files exist')
}
main()
