import type { MonsterData } from '../config'
import type { HunterId } from '../rankings'

export const galdhand: MonsterData = {
  id: 'galdhand', name: 'ガルドハンド', fieldId: 'FIELD_008',
  model: 'models/galdhand/galdhand.glb',
  hp: 1120, speed: 4.0, power: 1, scale: 1.07, yawOffset: 0, footOffset: 0, radius: 1.35,
  metallic: true, rigidMeshes: true, groundRigid: true, motions: {}, emitters: [],
  parts: [
    { name: '掌', bone: 'GaldhandPalm', offset: [0,0,0], radius: 1.25, multiplier: 1, stagger: 0 },
    { name: '手首の紫晶', bone: 'GaldhandCrystal', offset: [0,0,0], radius: .66, multiplier: 1, stagger: 0 },
    { name: '黒爪', bone: 'GaldhandFingers', offset: [0,0,0], radius: 1.18, multiplier: 1, stagger: 0 },
  ],
  ai: { wake: 22, turnSpeed: 6.5, stagger: Infinity, topple: Infinity, enabledAttacks: [] },
  rage: { hpRatio: .42, speed: 1, tempo: 1, chainDelay: 0 },
}

export const earthGaldhand:MonsterData={...galdhand,id:'earth-galdhand',hp:1600}
export const mr4HeianGaldhand:MonsterData={...galdhand,id:'emperor-mr4-heian-galdhand',fieldId:'FIELD_004',hp:1410}
type EmergencyGaldhand = MonsterData & { galdhandProfile: 'earth-emergency' }

/** The solo emergency quest is the source of truth for new Galdhand encounters. */
export const emergencyGaldhandBase: EmergencyGaldhand = {
  ...earthGaldhand, hp: 2700, soloImpactTuned: true, galdhandProfile: 'earth-emergency',
}

/** Give new quests their own ID while retaining the emergency behavior and balance. */
export function createEmergencyGaldhand(options: {
  id: string; fieldId?: MonsterData['fieldId']; hp?: number
}): EmergencyGaldhand {
  const {id,fieldId=emergencyGaldhandBase.fieldId,hp=emergencyGaldhandBase.hp}=options
  if (!id.trim() || [galdhand.id,earthGaldhand.id,mr4HeianGaldhand.id].includes(id))
    throw new Error('Use a distinct monster ID for a new Galdhand encounter.')
  if (!Number.isInteger(hp) || hp<=0) throw new Error('Galdhand HP must be a positive integer.')
  return {...emergencyGaldhandBase,id,fieldId,hp}
}
export const hasEmergencyGaldhandProfile=(data:MonsterData)=>
  data.id===earthGaldhand.id || ('galdhandProfile' in data && data.galdhandProfile==='earth-emergency')
export const isGaldhand=(data:MonsterData)=>
  data.id===galdhand.id || data.id===mr4HeianGaldhand.id || hasEmergencyGaldhandProfile(data)
export const earthGaldhandTuning={
  targetClearSeconds:55,
  sniperHitCap:1400,
  hunterDamage:{greatsword:.49,flare:.60,reaper:.62,prankster:.91,mimic:.43,sniper:2.10,naganotama:.89,tachi:1} satisfies Record<HunterId,number>,
}

type Hit = { at: number; damage: number; chip: number; width: number; reach: number; purple?: true; unblockable?: true }
type Move = { label: string; recovery: number; hits: readonly Hit[] }

export const moves = {
  palm: { label: '掌落とし', recovery: .97, hits: [
    { at: .31, damage: 23, chip: 12, width: 3.8, reach: 4.9, purple: true },
  ] },
  claws: { label: '黒爪二連', recovery: .64, hits: [
    { at: .28, damage: 11, chip: 5, width: 2.05, reach: 4.6 },
    { at: .72, damage: 16, chip: 9, width: 2.25, reach: 4.8 },
  ] },
  stake: { label: '爪杭突き', recovery: 1.12, hits: [
    { at: .30, damage: 18, chip: 10, width: 1.65, reach: 11.2 },
  ] },
  grab: { label: '握り潰し', recovery: 1.05, hits: [
    { at: .40, damage: 25, chip: 0, width: 2.9, reach: 4.5, unblockable: true },
  ] },
  charged: { label: '黒爪・時間差二連突き', recovery: 1.5, hits: [
    { at: .32, damage: 15, chip: 9, width: 2, reach: 9.1 },
    { at: .82, damage: 22, chip: 13, width: 2.45, reach: 8.2 },
  ] },
  ultimate: { label: '巨掌封震', recovery: 1.8, hits: [
    { at: .82, damage: 15, chip: 10, width: 3.5, reach: 11.5 },
    { at: 1.40, damage: 29, chip: 17, width: 4.65, reach: 7.4, purple: true },
  ] },
} as const satisfies Record<string, Move>

export type MoveId = keyof typeof moves
export const trap = { delay: .85, radius: 1.42, damage: 12, chip: 5, linger: 1.5, speed: .82 }
