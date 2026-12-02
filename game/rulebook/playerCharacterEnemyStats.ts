import type { NpcCommandId } from '../../shared/tree/battle/Card'
import type { EnemyDefinition } from '../../shared/tree/battle/Character'

/**
 * Level-1 band matches skeletonWarrior (constitution 19, strength 10, defense 7).
 * Moves are existing NpcCommandIds. null is a skipped turn, same as getNpcMove.
 * Ids that already have a hand-authored block in npcStatsMapByLevel are omitted
 * so those rows stay the source of truth.
 */
const MOVES: readonly (NpcCommandId | null)[] = [
    'swordWack',
    'block',
    'rustyPokeLow',
    'jab',
]

const NEW_CAST = [
    'bloatDemon',
    'bogSpirit',
    'bookle',
    'bumbit',
    'frogKnight',
    'frogWizard',
    'goblinDragon',
    'greenJester',
    'jerry',
    'lichLord',
    'mushroomFarmer',
    'notoriousBean',
    'penguinKnight',
    'snacky',
    'theHatefly',
    'trioOfFools',
    'wimpyGuard',
] as const

function levels(): Record<string, EnemyDefinition> {
    const out: Record<string, EnemyDefinition> = {}
    for (let n = 1; n <= 10; n++) {
        out[String(n)] = {
            level: n,
            magic: 0,
            constitution: 19 + (n - 1) * 8,
            strength: 10 + (n - 1) * 2,
            defense: 7 + (n - 1),
            moves: MOVES,
        }
    }
    return out
}

export const playerCharacterEnemyStats: Record<
    string,
    Record<string, EnemyDefinition>
> = Object.fromEntries(NEW_CAST.map(id => [id, levels()]))
