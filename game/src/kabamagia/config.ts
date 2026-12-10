import type { MonsterData } from '../config'

export const kabamagia: MonsterData = {
  id: 'kabamagia', name: 'カバマジア', fieldId: 'FIELD_004',
  model: 'models/kabamagia/kabamagia.glb',
  hp: 1450, speed: 3.35, power: 1, scale: .86, yawOffset: 0, footOffset: 0, radius: 1.42,
  motions: {}, emitters: ['KabamagiaMouth'],
  parts: [
    { name: '頭部', bone: 'KabamagiaHead', offset: [0,.02,1.09], radius: 1.37, multiplier: 1.12, stagger: 0 },
    { name: '胴体', bone: 'KabamagiaBody', offset: [0,-.30,-1.17], radius: 1.55, multiplier: 1, stagger: 0 },
    { name: '前脚', bone: 'KabamagiaBody', offset: [0,-1.13,.27], radius: 1.12, multiplier: 1, stagger: 0 },
    { name: '後脚', bone: 'KabamagiaBody', offset: [0,-1.13,-2.20], radius: 1.12, multiplier: 1, stagger: 0 },
  ],
  ai: { wake: 18, turnSpeed: 3.3, stagger: Infinity, topple: Infinity, enabledAttacks: [] },
  rage: { hpRatio: .45, speed: 1.15, tempo: 1.2, chainDelay: 0 },
}

export const rage = { hp: .45, movement: 1.15, tempo: 1.20, damage: 1.15 }
export const ultimate = { focus: 1.5, release: .46, speed: 15, radius: 12, damage: .65,
  fatigue: 2.5, interrupt: 80, down: 3, retry: 3.4 }
export const mudRules = { capacity: 12, duration: 4, walk: .9, damage: 2, lossPerDamage: .16 }

export const attacks = {
  charge: { name: '重量突進', hint: '進路を横へ', windup: .80, active: .75, recovery: .90, damage: .16, cooldown: 2.8, mud: 2 },
  bite: { name: '大口噛みつき', hint: '側面へ', windup: .45, active: .16, recovery: .50, damage: .09, cooldown: 1.35, mud: 0 },
  press: { name: '重圧ボディプレス', hint: '側面か後方へ', windup: .90, active: .22, recovery: 1.20, damage: .20, cooldown: 2.5, mud: 3 },
  spit: { name: '泥弾吐き', hint: '着弾の円の間へ', windup: .70, active: .23, recovery: .80, damage: .07, cooldown: 3.5, mud: 3 },
  roll: { name: '横転圧殺', hint: '倒れる側から離れろ', windup: .65, active: .62, recovery: 1.00, damage: .14, cooldown: 5.0, mud: 2 },
  sweep: { name: '泥かき横薙ぎ', hint: '乾いた肩側へ', windup: 1.14, active: .61, recovery: 1.53, damage: .21, cooldown: 7.5, mud: 0 },
  scatter: { name: '泥魔散布', hint: '散布後に反撃', windup: 1.0, active: .26, recovery: 1.30, damage: 0, cooldown: 8, mud: 6 },
}

export type MudAttack = keyof typeof attacks
export const attackIds = Object.keys(attacks) as MudAttack[]
