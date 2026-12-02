import type { NpcCommandId } from '../../shared/tree/battle/Card'
import { PLAYER_CHARACTER_IDS } from '../../shared/tree/battle/Characters'
import { playerCharacterEnemyStats } from '../rulebook/playerCharacterEnemyStats'

/**
 * Fast daily gate. No Pixi, no socket.
 * Card and enemy lines are the action strings already in commandDefinitionsMap:
 *   swordWack / rustyPokeLow = deal(strength)
 *   jab = deal(strength * .5)
 *   block = addBlock(defense)
 * Player chooses among the legal cards, then the enemy's cycle resolves.
 */

export const COMMAND_ACTIONS: Record<string, string> = {
    swordWack: 'deal(strength)',
    rustyPokeLow: 'deal(strength)',
    jab: 'deal(strength * .5)',
    block: 'addBlock(defense)',
}

type Actor = { hp: number; block: number; strength: number; defense: number }

type CardPlay = {
    id: string
    energy: number
    actions: string
    kind: 'deal' | 'block'
}

const HAND: CardPlay[] = [
    { id: 'strike', energy: 1, actions: 'deal(strength)', kind: 'deal' },
    { id: 'jab', energy: 1, actions: 'deal(strength * .5)', kind: 'deal' },
    { id: 'shield', energy: 1, actions: 'addBlock(defense)', kind: 'block' },
]

export type FightInput = {
    pc: { hp: number; strength: number; defense: number }
    enemyId: string
    enemy: { hp: number; strength: number; defense: number; moves: readonly (NpcCommandId | null)[] }
    energyPerTurn?: number
    maxTurns?: number
}

function damageOf(actions: string, src: Actor): number {
    if (actions.includes('* .5') || actions.includes('* 0.5')) return src.strength * 0.5
    if (actions.startsWith('deal(strength)')) return src.strength
    return 0
}

function hit(src: Actor, dst: Actor, raw: number) {
    const dealt = Math.max(0, raw - dst.block)
    dst.block = Math.max(0, dst.block - raw)
    dst.hp -= dealt
}

function apply(actions: string, src: Actor, dst: Actor) {
    if (actions.startsWith('addBlock')) {
        src.block += src.defense
        return
    }
    const raw = damageOf(actions, src)
    if (raw > 0) hit(src, dst, raw)
}

/** Deterministic: kill if possible, else block if the next hit breaks us, else biggest deal. */
export function choosePlay(
    energy: number,
    pc: Actor,
    enemy: Actor,
    incoming: number
): CardPlay | null {
    const legal = HAND.filter(c => c.energy <= energy)
    const kill = legal
        .filter(c => c.kind === 'deal' && damageOf(c.actions, pc) >= enemy.hp + enemy.block)
        .sort((a, b) => a.energy - b.energy)[0]
    if (kill) return kill
    if (incoming > pc.block) {
        const block = legal.find(c => c.kind === 'block')
        if (block) return block
    }
    const deals = legal.filter(c => c.kind === 'deal')
    deals.sort((a, b) => damageOf(b.actions, pc) - damageOf(a.actions, pc))
    return deals[0] ?? null
}

function incomingDamage(move: NpcCommandId | null, enemy: Actor, pc: Actor): number {
    if (move == null) return 0
    const actions = COMMAND_ACTIONS[move]
    if (!actions || actions.startsWith('addBlock')) return 0
    return Math.max(0, damageOf(actions, enemy) - pc.block)
}

export function playFight(input: FightInput): { won: boolean; turns: number } {
    const pc: Actor = { hp: input.pc.hp, block: 0, strength: input.pc.strength, defense: input.pc.defense }
    const enemy: Actor = {
        hp: input.enemy.hp,
        block: 0,
        strength: input.enemy.strength,
        defense: input.enemy.defense,
    }
    const energyPerTurn = input.energyPerTurn ?? 3
    const maxTurns = input.maxTurns ?? 30
    const moves = input.enemy.moves

    for (let turn = 1; turn <= maxTurns; turn++) {
        let energy = energyPerTurn
        pc.block = 0
        const move = moves[(turn - 1) % moves.length]
        while (energy > 0 && enemy.hp > 0 && pc.hp > 0) {
            const incoming = incomingDamage(move, enemy, pc)
            const play = choosePlay(energy, pc, enemy, incoming)
            if (!play) break
            energy -= play.energy
            apply(play.actions, pc, enemy)
        }
        if (enemy.hp <= 0) return { won: true, turns: turn }
        if (move != null) {
            const actions = COMMAND_ACTIONS[move]
            if (actions) apply(actions, enemy, pc)
        }
        enemy.block = 0
        if (pc.hp <= 0) return { won: false, turns: turn }
    }
    return { won: false, turns: maxTurns }
}

export function fightForCastMember(id: string, hpScale = 1): FightInput {
    const row = playerCharacterEnemyStats[id as keyof typeof playerCharacterEnemyStats]?.['1']
    if (!row) throw new Error(`no level-1 enemy row for ${id}`)
    return {
        pc: { hp: 80, strength: 18, defense: 8 },
        enemyId: id,
        enemy: {
            hp: Number(row.constitution) * hpScale,
            strength: row.strength,
            defense: row.defense,
            moves: row.moves,
        },
    }
}

/** Try candidates. Return the first seed the sim wins. Null if none do. */
export function acceptDailySeed(
    candidates: string[],
    fightFor: (seed: string) => FightInput = seed => {
        const i = Math.abs(hash(seed)) % PLAYER_CHARACTER_IDS.length
        return fightForCastMember(PLAYER_CHARACTER_IDS[i])
    }
): string | null {
    const cap = Math.min(candidates.length, 8)
    for (let i = 0; i < cap; i++) {
        if (playFight(fightFor(candidates[i])).won) return candidates[i]
    }
    return null
}

function hash(s: string): number {
    let h = 0
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
    return h
}
