import { deepStrictEqual as equals, ok } from 'assert'
import { readFileSync } from 'fs'
import { PLAYER_CHARACTER_IDS, sharedCastEnemyTint } from '../../shared/tree/battle/Characters'
import { playerCharacterEnemyStats } from '../rulebook/playerCharacterEnemyStats'
import { npcStatsMapByLevel } from '../rulebook/npcStatsMapByLevel'
import {
    COMMAND_ACTIONS,
    acceptDailySeed,
    fightForCastMember,
    playFight,
} from './headlessDaily'

const commandSrc = readFileSync('game/rulebook/commandDefinitionsMap.ts', 'utf8')

export const suites = {
    'headless daily': {
        'command strings are the real commandDefinitionsMap'() {
            ok(commandSrc.includes("swordWack: ['Sword Wack', 'deal(strength)']"))
            ok(commandSrc.includes("jab: ['Jab', 'deal(strength * .5)']"))
            ok(commandSrc.includes("rustyPokeLow: ['Rusty Poke Low', 'deal(strength)']"))
            ok(commandSrc.includes("actions: 'addBlock(defense)'"))
            equals(COMMAND_ACTIONS.swordWack, 'deal(strength)')
            equals(COMMAND_ACTIONS.jab, 'deal(strength * .5)')
            equals(COMMAND_ACTIONS.block, 'addBlock(defense)')
        },
        'every player character can be an enemy at level 1'() {
            for (const id of PLAYER_CHARACTER_IDS) {
                const row = npcStatsMapByLevel[id]?.['1'] ?? npcStatsMapByLevel[id]?.[1 as unknown as string]
                ok(row, `${id} missing from npcStatsMapByLevel`)
                ok(row.moves.length >= 3, `${id} move cycle too short`)
            }
        },
        'new cast rows stay in the skeletonWarrior level-1 band'() {
            const frog = playerCharacterEnemyStats.frogKnight?.['1']
            ok(frog)
            equals(frog!.constitution, 19)
            equals(frog!.strength, 10)
            equals(frog!.defense, 7)
        },
        'a normal daily seed is won by playing cards'() {
            const seed = acceptDailySeed(['daily-a', 'daily-b'])
            ok(seed, 'sim should win a level-1 cast enemy')
            ok(playFight(fightForCastMember('frogKnight')).won)
        },
        'an unwinnable room is rejected'() {
            const seed = acceptDailySeed(['too-big'], () => {
                const fight = fightForCastMember('frogKnight', 100)
                fight.pc.strength = 1
                fight.pc.hp = 10
                fight.enemy.strength = 40
                return fight
            })
            equals(seed, null)
        },
        'a shared spine is tinted only on the enemy'() {
            equals(sharedCastEnemyTint('frogKnight', true, 'pc'), null)
            ok(sharedCastEnemyTint('frogKnight', false, 'npc-1'))
            equals(sharedCastEnemyTint('cultist', false, 'npc-2'), null)
        },
    },
}
