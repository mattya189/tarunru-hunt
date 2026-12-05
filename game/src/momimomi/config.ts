import type { MonsterData } from '../config'
export const moves={
  opening:['落ち葉の時期になりましたね',4,0,0],
  beam:['モミジ砲',4.30,9,2.5], links:['落ち葉の繋がり',4.30,12,2],
  rush:['紅葉風',3.90,9,2], hide:['いないいない葉',8,22,1.8],
  cutter:['葉っぱカッター',1.50,3,3.4], hands:['落ち葉の怨返し',2.70,7,2.6],
  hunt:['落ち葉狩り',4.60,13,2.4], autumn:['秋の終わり',5.80,24,1.7],
  combo:['紅葉八連撃',5,6,3.4], summon:['蘇れ',5.2,0,0],
  rage:['怨秋覚醒',4,0,0], stagger:['大怯み',2,0,0],
} as const
export type Move=keyof typeof moves
export const ordinary=['beam','links','rush','hide','cutter','hands','hunt','autumn','combo'] as const
export type AttackMove=typeof ordinary[number]
export const impacts=[.60,.85,1.10,1.35,2.05,2.80,3.50]
export const tuning={
  hp:4100,attackTempo:1.06,recoveryGap:.65,retreatGap:1.25,
  fieldRadius:4.2,safeRadius:6,linkLifetime:8,linkHitGap:.65,
  grudge:true,immune:2,echoLife:25,echoHp:.08,echoPower:.6,echoReturn:.05,
  echoBossGap:8,echoSiblingGap:5,echoRange:9,
}
export const recovery={
  beam:[3.61,.22],links:[2.35,.50],rush:[3.10,.24],hide:[6,.35],
  cutter:[.9,.18],hands:[2.2,.22],hunt:[3.85,.25],autumn:[3.8,.40],combo:[3.68,.45],
} satisfies Record<AttackMove,readonly [number,number]>

// Outgoing hit multipliers for this quest only. They do not alter weapons in other hunts.
export const partResponse={greatsword:.71,flare:.87,reaper:.98,prankster:.79,mimic:.875,sniper:.94,naganotama:1.15,tachi:.88} as const
export const momimomi:MonsterData={
  id:'momimomi_g',name:'モミモミG',fieldId:'FIELD_005',model:'models/momimomi/autumn.glb',
  hp:tuning.hp,speed:4.15,power:1,scale:.65,yawOffset:0,footOffset:0,radius:1.05,
  emitters:['Thorax','UpperArmR4','UpperArmL4','LowerArmR4','LowerArmL4'],
  parts:[{name:'落葉の渦',bone:'VortexMiddle',offset:[0,-.25,.15],radius:2.5,multiplier:1,stagger:1},
    {name:'怨念核',bone:'Thorax',offset:[.43,0,.95],radius:2.1,multiplier:1.17,stagger:1.3}],
  motions:{},ai:{wake:60,turnSpeed:3.6,stagger:Infinity,topple:Infinity,enabledAttacks:[]},
  rage:{hpRatio:.35,speed:1.15,tempo:1.2,chainDelay:.8}
}
export const cameraProfile={pitch:.34,distance:{portrait:18,landscape:18,victory:17},focusHeight:{portrait:4,landscape:4,victory:3.3},targetTracking:{fraction:.28,distance:4}}
export const mr4Momimomi:MonsterData={
  ...momimomi,id:'emperor-mr4-momimomi',hp:4200,bgm:'thunder-of-the-final-ritual.m4a',
}
export const mr4MomimomiDamage={weak:34,midWeak:37,main:44,strong:66} as const
