import type { MonsterData } from '../config'
import { flightHeights } from '../manbunwaldo/config'

export const tail = Array.from({length:8}, (_, i) => 'Tail0'+i)
export const gold = 0xffc34c
export const violet = 0xb64bff
export const kokkoFlight = { rain:flightHeights.spiral, drop:flightHeights.drop, low:flightHeights.reverse } as const

export const dokudoku:MonsterData = {
  id:'dokudoku-kokko', name:'ドクドクコッコー', fieldId:'FIELD_009',
  model:'models/dokudoku/dokudoku.glb', bgm:'seijin-shikkaku.m4a', meshopt:true,
  hp:3200, speed:4.55, power:1, scale:1.06, radius:1.16, yawOffset:0, footOffset:0, flightFloorContact:1.5,
  parts:[
    {name:'頭',bone:'Head',offset:[0,.11,.34],radius:.73,multiplier:1.22,stagger:1.25},
    {name:'首',bone:'Neck',offset:[0,-.28,.1],radius:.67,multiplier:1.05,stagger:.9},
    {name:'胴下',bone:'Pelvis',offset:[0,-.69,.36],radius:1.06,multiplier:1,stagger:1},
    {name:'胸',bone:'Thorax',offset:[0,-.45,0],radius:1.02,multiplier:1,stagger:1},
    {name:'脚',bone:'ShinL',offset:[0,-.37,-.27],radius:.54,multiplier:.94,stagger:1.25},
    {name:'脚',bone:'ShinR',offset:[0,-.37,-.27],radius:.54,multiplier:.94,stagger:1.25},
    {name:'尻尾',bone:'Tail04',offset:[0,0,0],radius:.68,multiplier:.89,stagger:.7},
  ],
  emitters:['Head','Neck','FootL','FootR','WingHandL','WingHandR',...tail],
  ai:{wake:24,turnSpeed:4.8,stagger:450,topple:1150,enabledAttacks:[]},
  rage:{hpRatio:.42,speed:1.12,tempo:1.14,chainDelay:.55}, motions:{},
}

export const mr4Dokudoku:MonsterData={...dokudoku,id:'emperor-mr4-dokudoku',fieldId:'FIELD_005',hp:2900}
export const isDokudoku=(data:MonsterData)=>data.id===dokudoku.id||data.id===mr4Dokudoku.id

// Direct hits only. Poison ticks and non-damaging status moves are left as-is.
export const mr4KokkoDamage={light:34,main:44,heavy:66} as const
// Calibrated for this quest only. The playable hunters' base stats stay unchanged.
export const mr4KokkoMatchups={greatsword:1.11,flare:1.052,reaper:1.29,prankster:.96,mimic:1.40,sniper:1.48,naganotama:.823,tachi:1.04}

export const moves = {
  dust:{label:'金粉散布',tell:'金の波を越えろ · 白い帯が安全',wind:1.18,rest:.76,cd:15},
  magnet:{label:'電磁熟考',tell:'横へ回避して引力を断て',wind:1.14,rest:.75,cd:22},
  scratch:{label:'引っ掻く',tell:'爪が光った · ガード可',wind:.49,rest:.78,cd:2.5},
  cry:{label:'毒の雄叫び',tell:'広がる毒の波を回避',wind:.91,rest:1.06,cd:8},
  charge:{label:'コケ突進',tell:'予告線の真横へ',wind:.78,rest:3.15,cd:15},
  tail:{label:'フリフリン',tell:'背後に尾を二振り · 叩きつけの後は全方位の毒波',wind:.78,rest:1.43,cd:8},
  swap:{label:'毒の奇跡',tell:'光の輪で毒と金粉が入れ替わる',wind:1.08,rest:1.13,cd:12},
  rain:{label:'金雨',tell:'上空を旋回 · 金の予告帯から外へ',wind:.81,rest:0,cd:17},
  kick:{label:'金キック',tell:'着地の二重円から離れろ',wind:.55,rest:2.38,cd:0},
  poisonDrop:{label:'毒玉落とし',tell:'背後に紫の尾 · 予告円の外へ',wind:.58,rest:2.38,cd:0},
  goldDrop:{label:'金玉落とし',tell:'背後に金の尾 · 着地後に遅れて爆発',wind:.58,rest:2.38,cd:0},
  ultimate:{label:'金粉吸い込み',tell:'金を集めている · 広がる爆風を回避',wind:2.46,rest:3.35,cd:31},
} as const
export const goldMoves = {
  goldFan:{label:'金羽扇',tell:'正面から横へ抜けろ',wind:0.93,rest:1.20,cd:12},
  goldPeck:{label:'金粉ついばみ',tell:'足元の先の予告円から外へ',wind:0.90,rest:1.10,cd:11},
  goldLanes:{label:'金尾二条',tell:'二条の線を確認 · 線のない側へ',wind:1.13,rest:1.30,cd:15},
  goldHalo:{label:'金冠輪',tell:'輪の内側か外側に入れ',wind:1.16,rest:1.34,cd:16},
} as const
export const kokkoMoves={...moves,...goldMoves}
export type GoldMove=keyof typeof goldMoves
export type KokkoMove=keyof typeof kokkoMoves
export const isGoldMove=(id:KokkoMove):id is GoldMove=>Object.prototype.hasOwnProperty.call(goldMoves,id)
export const goldFanHalfAngle=Math.PI*.30
export const goldShakeChances=[1,2,4,7,11,16,23,32,44,58,76,100] as const
