import type { HunterId } from '../rankings'
import type { MonsterData } from '../config'

export const kit = {
  peck:    {label:'つつく',          time:.95, cd:1.5, hits:[.40], damage:[8], guards:[true]},
  beam:    {label:'ペンギンビーム', time:2.8, cd:5, hits:[.92,1.48,2.05], damage:[6,6,6], guards:[true,true,true]},
  snow:    {label:'吹雪ブレス',     time:2.9, cd:7, hits:[1.1], damage:[16], guards:[true]},
  flash:   {label:'閃光玉を投げる', time:3.6, cd:12, hits:[2.3], damage:[0], guards:[true], large:true},
  tide:    {label:'海王玉を投げる', time:4.4, cd:14, hits:[3], damage:[22], guards:[true], large:true},
  hubris:  {label:'過信する',       time:1.5, cd:0, hits:[], damage:[], guards:[]},
  slide:   {label:'ペンギンスライダー',time:2.1, cd:6, hits:[.6], damage:[14], guards:[true]},
  taunt:   {label:'見くびる',       time:2.7, cd:8, hits:[], damage:[12], guards:[true]},
  flip:    {label:'悪魔への変身',   time:3.22, cd:0, hits:[], damage:[], guards:[]},
  spikes:  {label:'つらら落とし',   time:2.5, cd:5, hits:[1.3,1.8,2.3], damage:[14,14,14], guards:[false,false,false]},
  verdict: {label:'海王の裁き',     time:8, cd:16, hits:[2.34,5.65], damage:[8,30,18], guards:[false,false,false], large:true},
  dragon:  {label:'氷龍',           time:2.4, cd:6, hits:[.95], damage:[22], guards:[false]},
  mirror:  {label:'氷鏡反転',       time:3.5, cd:9, hits:[2.17], damage:[20], guards:[false], large:true},
  shatter: {label:'氷壁破砕',       time:2.5, cd:7, hits:[1.2], damage:[18], guards:[false]},
  claws:   {label:'逆転の氷爪',     time:2.3, cd:5, hits:[.75,1.36], damage:[12,18], guards:[true,false]},
  frenzy:  {label:'暴れ狂う',       time:7.5, cd:0, hits:[], damage:[16,16,16,32], guards:[false,false,false,false], large:true},
  shrink:  {label:'ペンギンに戻る', time:2.5, cd:0, hits:[], damage:[], guards:[]},
  fatigue: {label:'疲労',           time:4, cd:0, hits:[], damage:[], guards:[]},
} satisfies Record<string,{label:string;time:number;cd:number;hits:number[];damage:number[];guards:boolean[];large?:true}>

export type Move = keyof typeof kit
export type Form = 'penguin'|'hubris'|'turning'|'demon'|'frenzy'|'returning'|'fatigue'
export type Result = 'miss'|'evaded'|'guarded'|'perfect'|'hit'
export const prideDelta: Record<Result,number>={miss:6,evaded:8,guarded:12,perfect:20,hit:-10}
const resultPriority: Result[]=['miss','evaded','guarded','perfect','hit']
export const mergeResult = (a:Result,b:Result)=>resultPriority.indexOf(a)>resultPriority.indexOf(b)?a:b
export const makuaTuning={initialHp:2200, firstTransformAt:22, firstTransformHp:.5, demonDuration:18,
  prideLimit:100, hubrisAt:60, hubrisTempo:1.8, penguinSpeed:4, demonSpeed:6.5,
  flashSeconds:5, freezeSeconds:2.5, freezePresses:6, spikeLimit:9}
export const verdictWall={segments:64,inset:1.30,radius:.96,width:2.12,height:3.3,hp:100,lifetime:15}
export const makuaPenguin:MonsterData = {
  id:'makua_penguin',name:'マクア・ペンギン',fieldId:'FIELD_009',model:'models/makua/inversion-demon.glb',
  hp:makuaTuning.initialHp,speed:makuaTuning.penguinSpeed,power:1,scale:1.12,yawOffset:0,footOffset:0,radius:.78,
  parts:[
    {name:'顔',bone:'InversionPivot',offset:[0,.18,.2],radius:.76,multiplier:1,stagger:1},
    {name:'胴',bone:'GrowSpine',offset:[0,-.35,0],radius:.83,multiplier:1,stagger:1},
    {name:'脚',bone:'GrowPelvis',offset:[0,-1.03,0],radius:.78,multiplier:1,stagger:1},
    {name:'左腕',bone:'ElbowL',offset:[0,-.18,0],radius:.45,multiplier:1,stagger:1},
    {name:'右腕',bone:'ElbowR',offset:[0,-.18,0],radius:.45,multiplier:1,stagger:1},
  ],
  motions:{},emitters:['InversionPivot','WristL','WristR'],flightFloorContact:2,
  ai:{wake:45,turnSpeed:5.3,stagger:390,topple:Infinity,enabledAttacks:[]},
  rage:{hpRatio:.5,speed:6.5/4,tempo:1,chainDelay:.5}
}

export const mr4Makua:MonsterData={...makuaPenguin,id:'emperor-mr4-makua',hp:2200}
export const isMakuaPenguin=(data:MonsterData)=>data.id===makuaPenguin.id||data.id===mr4Makua.id

// Per-contact damage for this quest only. The flash still only inflicts status.
export const mr4MakuaDamage:Partial<Record<Move,readonly number[]>>={
  peck:[16],beam:[10,10,10],snow:[27],tide:[44],slide:[27],taunt:[22],
  spikes:[23,23,23],verdict:[12,44,27],dragon:[44],mirror:[44],shatter:[44],
  claws:[20,28],frenzy:[66,66,66,66],
}

// Local matchup tuning only. Global weapon stats and other hunts stay unchanged.
export const matchupDamage: Record<HunterId,number>={greatsword:1.19,flare:1.19,reaper:2.08,mimic:1.15,prankster:1.46,sniper:1.10,naganotama:.55,tachi:1}

export const mr4MakuaMatchup:Record<HunterId,number>={greatsword:1.28,flare:1.28,reaper:1.97,mimic:1.32,prankster:1.38,sniper:1.26,naganotama:.55,tachi:.94}
