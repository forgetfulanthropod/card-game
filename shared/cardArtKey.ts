/**
 * Exact upperFirst (matches lodash behavior used in Card.ts).
 */
function upperFirst(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s
}

/**
 * Pure function computing the renderer art key for a CardId.
 * Exact logic extracted from Card.ts (no side effects):
 *   - any id containing 'block' normalizes to 'block'
 *   - ids starting with 'basicAttack' become 'Attack'
 *   - otherwise upperFirst(id)
 * Result is the key used in cardArtAssets, e.g. 'cardTrance'
 */
export function computeCardArtKey(cardId: string): string {
  const id = cardId.includes('block') ? 'block' : cardId
  const suffix = id.indexOf('basicAttack') === 0 ? 'Attack' : upperFirst(id)
  return `card${suffix}`
  // pure helper used by Card renderer and verify (exact Card.ts logic)
}
