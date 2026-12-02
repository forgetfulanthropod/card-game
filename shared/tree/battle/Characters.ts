import { Sword, SwordParts } from '../Sword'
import type {
    CalculatedCharacterStats,
    CharacterStats,
    CharacterUid,
    StatModifiersMap,
} from './Character'
import type { Effect } from './Effect'
import type { Orb } from './Orb'

export type StanceId = 'avoidant' | 'neutral' | 'aggressive'

export type Characters = Record<CharacterUid, CharacterMeta>
export type EnemyCharacters = Record<CharacterUid, EnemyCharacterMeta>

/** TODO: simplify CharacterMeta, CharacterStats, OwnedCharacterStats,   */
export type EnemyCharacterMeta = Omit<
    CharacterMeta,
    'stance' | 'class' | 'stanceInPrevTurn'
> & {
    id: NonPlayerCharacterId
    level: string | number
    calculatedStats?: CalculatedCharacterStats
}
export interface CharacterMeta extends CharacterStats {
    id: CharacterId
    uid: CharacterUid
    isPc: boolean
    /** TODO: remove */
    hasMoved: boolean
    health: number
    block: number
    /** TODO: client should handle positioning  */
    x: number
    y: number
    screenX: number
    screenY: number
    stance: StanceId
    stanceInPrevTurn: StanceId
    effects: Effect[]
    orbs: Orb[]
    statModifiersMap: StatModifiersMap
    calculatedStats: CalculatedCharacterStats
    skin?: any
    talents?: any
    sword?: SwordParts
    lastTaunt: number
    taunt: number
}
export type CharacterClass = 'cleric' | 'knight' | 'wizard' | 'bard' | 'rogue'
export type Species = 'frogKnight' | 'warhog' | 'penguinKnight'

export type PlayerCharacterId =
    | 'bloatDemon'
    | 'bogSpirit'
    | 'bookle'
    | 'bumbit'
    | 'frogKnight'
    | 'frogWizard'
    | 'gnomeHooligan'
    | 'goblinDragon'
    | 'greenJester'
    | 'jerry'
    | 'lichLord'
    | 'matchaGelatinCube'
    | 'mushroomFarmer'
    | 'notoriousBean'
    | 'orcWarrior'
    | 'penguinKnight'
    | 'skeletonWarrior'
    | 'snacky'
    | 'theHatefly'
    | 'trioOfFools'
    | 'warhog'
    | 'wimpyGuard'

/** Runtime list. The check below fails the build if it drifts from PlayerCharacterId. */
export const PLAYER_CHARACTER_IDS = [
    'bloatDemon',
    'bogSpirit',
    'bookle',
    'bumbit',
    'frogKnight',
    'frogWizard',
    'gnomeHooligan',
    'goblinDragon',
    'greenJester',
    'jerry',
    'lichLord',
    'matchaGelatinCube',
    'mushroomFarmer',
    'notoriousBean',
    'orcWarrior',
    'penguinKnight',
    'skeletonWarrior',
    'snacky',
    'theHatefly',
    'trioOfFools',
    'warhog',
    'wimpyGuard',
] as const

type _MissingPlayerId = Exclude<PlayerCharacterId, (typeof PLAYER_CHARACTER_IDS)[number]>
const _playerIdsCovered: [_MissingPlayerId] extends [never] ? true : never = true
void _playerIdsCovered

/** Enemy copy of a player spine. Null when this actor is the player's own. */
export function sharedCastEnemyTint(
    id: string,
    isPc: boolean,
    uid: string
): { red: number; green: number; blue: number; saturation: number } | null {
    if (isPc) return null
    if (!(PLAYER_CHARACTER_IDS as readonly string[]).includes(id)) return null
    let h = 0
    for (let i = 0; i < uid.length; i++) h = (h * 33 + uid.charCodeAt(i)) >>> 0
    return {
        red: 1.4 + (h % 4) * 0.2,
        green: 0.45 + ((h >>> 3) % 4) * 0.08,
        blue: 0.35 + ((h >>> 6) % 4) * 0.1,
        saturation: 0.15,
    }
}

/**
 * to make a player character with same Id, just copy the ID over,
 * duplicate iDs are ok, so vice versa too!
 */
export type NonPlayerCharacterId =
    | PlayerCharacterId
    | 'bosshogJurgen'
    | 'brimboneSkeleton'
    | 'cultist'
    | 'gnomeBandit'
    | 'gnomeBigBomber'
    | 'gnomeHooligan'
    | 'gnomeProspector'
    | 'groghog'
    | 'halfdan'
    | 'matchaGelatinCube'
    | 'mimic'
    | 'orcWarrior'
    | 'plaguehog'
    | 'skeletonWarrior'
    | 'toadmaw'
    | 'warhog'
    | 'warhogRaider'
    | 'frostHog'

export type CharacterId = PlayerCharacterId | NonPlayerCharacterId
