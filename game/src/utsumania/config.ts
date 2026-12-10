import type { MonsterData, Motion } from '../config'
import type { HunterId } from '../rankings'

export const moves = {
  leave: {label:'離れてよ', wind:3, active:2, rest:0, cd:10, damage:0},
  doll: {label:'人形作り', wind:1.2, active:.16, rest:1.8, cd:13, damage:0},
  surge: {label:'呪いの暴走', wind:2, active:1.5, rest:4, cd:30, damage:48},
  sweep: {label:'八つ当たり', wind:.7, active:.18, rest:1.2, cd:3.5, damage:33},
  slam: {label:'情緒不安定', wind:1.4, active:.18, rest:2, cd:7, damage:38},
  repel: {label:'近寄らないで', wind:.5, active:.32, rest:1.2, cd:9, damage:28},
  thread: {label:'呪縛の糸', wind:1, active:.22, rest:1.5, cd:12, damage:23},
  wave: {label:'憂鬱の奔流', wind:1.1, active:.65, rest:1.8, cd:8, damage:30},
  chase: {label:'追いすがる憂鬱', wind:1.16, active:1.45, rest:1.58, cd:13, damage:36},
  diary: {label:'呪いの日記', wind:1.5, active:.22, rest:4, cd:0, damage:110},
  rage: {label:'感情崩壊', wind:1.2, active:.3, rest:.5, cd:0, damage:0},
} as const
export const chaseTuning={
  speed:7.15, steerTime:.65, steerRate:.92, commitLead:.28,
  width:1.34, pairedGrace:.28, dollDamage:28, minDollRange:3.25, maxDollRange:13.4,
} as const
export const dollFieldRadius = { normal: 11, enraged: 13 }
export const dollProjectile = { normalSpeed: 12, enragedSpeed: 15, damage: 16 }
export const threadBuff = { duration:8, damage:1.25 } as const

export type Move = keyof typeof moves
export const clips: Record<Move,Motion> = {
  leave:'roar',doll:'summon',surge:'special',sweep:'swipe',slam:'rush',repel:'leap',
  thread:'beamPrep',wave:'beamFire',chase:'run',diary:'ultimateCharge',rage:'enrage'
}
const motions:MonsterData['motions']={}
for(const [clip,key] of Object.entries({...clips,idle:'idle',walk:'walk',run:'run',sigh:'rageIdle',
  back:'paperBack',side:'paperStrafe',turnLeft:'turn',turnRight:'turnRight',hit:'hit',stagger:'stagger',
  fall:'fall',rise:'getUp',defeat:'defeat'})) motions[key as Motion]={clip}

export const utsumania:MonsterData={
  id:'utsumania', name:'ウツマニア',fieldId:'FIELD_008',model:'models/utsumania/utsumania.gltf',
  hp:1500,speed:5.2,power:1,scale:.935,yawOffset:0,footOffset:.015,radius:.85,
  parts:[
    {name:'精神核',bone:'SpineChest',offset:[0,.2,.16],radius:.53,multiplier:1.3,stagger:0},
    {name:'胴',bone:'Pelvis',offset:[0,.08,0],radius:1.02,multiplier:1,stagger:0},
    {name:'頭',bone:'Head',offset:[0,.07,0],radius:.48,multiplier:1,stagger:0},
  ], motions,ai:{wake:45,turnSpeed:4,stagger:Infinity,topple:Infinity,enabledAttacks:[]},
  rage:{hpRatio:.4,speed:6.2/5.2,tempo:1.15,chainDelay:.5},
}
export const earthUtsumania:MonsterData={...utsumania,id:'earth-utsumania',hp:1850}
export const isUtsumania=(data:MonsterData)=>data.id===utsumania.id||data.id===earthUtsumania.id
export const earthCurseTuning={
  targetClearSeconds:70,
  hunterDamage:{greatsword:1,flare:.97,reaper:.72,prankster:.98,mimic:.94,sniper:.80,naganotama:.86,tachi:1} satisfies Record<HunterId,number>,
}

export const dollData:MonsterData={...utsumania,id:'utsumania-doll',name:'呪いの人形',model:'models/utsumania/doll.glb',
  hp:100,scale:1,radius:.5,motions:{idle:{clip:'idle'}},parts:[
    {name:'人形',bone:'Doll',offset:[0,.6,0],radius:.8,multiplier:1,stagger:0}
  ]}
