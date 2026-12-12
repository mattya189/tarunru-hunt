import type { MonsterData } from '../config'

export const faces = ['和平','強硬','中立'] as const
export const colors = [0x70efa0,0xff5532,0x80ccff] as const
// Local hunt-time fit, applied once on the hunter-to-monster side.
export const matchup={greatsword:1.36,flare:.78,reaper:1.10,mimic:1.12,prankster:1.65,sniper:.86,naganotama:.74,tachi:1.09}
export const tau = Math.PI * 2
function move(label:string, damage:number, wind:number, active:number, rest:number, face=-1) {
  return {label, damage, wind, active, rest, face}
}
export const vetoRadius=3.45
export const moves = {
  stomp:move('巨脚踏砕',33,.82,.13,.63),
  march:move('三国連踏',42,.85,1.14,.96),
  wave:move('和平の波動',38,.97,1.1,.77,0),
  seals:move('偽りの停戦',46,1.45,.19,.87,0),
  rush:move('武力介入',50,.87,1.15,1.44,1),
  beam:move('宣戦光線',50,1.16,.55,1.54,1),
  fans:move('三国包囲',42,.97,.28,.87,2),
  spin:move('円卓旋回',46,.82,.82,1.15,2),
  orbs:move('交渉決裂',40,.82,2.1,.96),
  veto:move('拒否権発動',42,.98,.16,.92),
  treaty:move('三国条約破棄',59,2.5,.24,3.5),
}
export type Move = keyof typeof moves
const part=(name:string,bone:string,radius:number,x=0,y=0,z=0):MonsterData['parts'][number]=>({
  name,bone,radius,offset:[x,y,z],multiplier:1,stagger:1,
})
// Three's GLTFLoader strips punctuation from node names for property bindings.
export const tripolitics:MonsterData = {
  id:'tripolitics',name:'トリポリティクス',fieldId:'FIELD_004',model:'models/tripolitics/model.glb',
  hp:3300,speed:3.65,power:1,scale:1.25,yawOffset:0,footOffset:0,radius:.62,flightFloorContact:0,
  parts:[part('胴','ThoraxYaw',1.04),part('均衡核','EquilibriumCore',.75),
    ...['Peace','Hawk','Neutral'].map(n=>part('顔','Face'+n,.65)),
    ...[0,1,2].flatMap(i=>[part('腰脚','Hip'+i,.65,0,-.1,.63),part('膝','Knee'+i,.62),
      part('脛','Knee'+i,.54,-.07,-.93,.28),part('足首','Ankle'+i,.56),
      part('巨爪','Talon'+i,.72,0,0,.22)])],
  motions:{idle:{clip:'idle'},walk:{clip:'tripod_walk'},roar:{clip:'roar'},hit:{clip:'recoil'},
    defeat:{clip:'recoil'},special:{clip:'diplomatic_rupture'}},
  ai:{wake:50,turnSpeed:2,stagger:Infinity,topple:Infinity,enabledAttacks:[]},
  rage:{hpRatio:.3,speed:1,tempo:1,chainDelay:0},
}
export const tripoliticsQuest = {
  monster:tripolitics,name:'平安廃墟の三国会談',difficulty:2 as const,icon:'tripolitics',
  species:'三国均衡獣',englishName:'Tripolitics',targets:['トリポリティクス1体'],
  briefing:'三国の使節が消えた会談場で、三つの顔が今も発言を続けている。平安廃墟で三国均衡獣を討伐せよ。',
  attacks:Object.values(moves).map(m=>m.label).join('、'),
  advice:['緑と金の波は脚の間へ。赤い射線は横へ歩いて抜けよう。','青い扇の間は安全。旋回刃には懐へ踏み込める。','三色のコアが白熱したら外周へ。条約破棄の後は3.5秒間、脚を狙える。'],
}
