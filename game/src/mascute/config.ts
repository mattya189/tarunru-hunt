import type { MonsterData } from '../config'

export const mascuteData:MonsterData={
  id:'mascute',name:'マスキュート',fieldId:'FIELD_009',model:'models/mascute/ghost.glb',
  hp:4370,speed:4.5,power:1,scale:1.07,yawOffset:0,footOffset:.10,radius:.82,
  flightFloorContact:0, motions:{},
  parts:[
    {name:'霊核',bone:'Root',offset:[0,1.12,0],radius:.91,multiplier:1,stagger:1},
    {name:'額',bone:'Head',offset:[0,.48,.1],radius:.60,multiplier:1.1,stagger:1},
    ...['Hand_L','Hand_R'].map((bone,i)=>({name:i?'右手':'左手',bone,offset:[0,.18,0] as [number,number,number],radius:.4,multiplier:1,stagger:1}))
  ],ai:{wake:45,turnSpeed:5,stagger:Infinity,topple:Infinity,enabledAttacks:[]},
  rage:{hpRatio:.45,speed:1.2,tempo:1.15,chainDelay:1.8}
}
export const mr4Mascute:MonsterData={...mascuteData,id:'emperor-mr4-mascute',hp:3450}
export const isMascute=(data:MonsterData)=>data.id===mascuteData.id||data.id===mr4Mascute.id

// Contact damage only; lingering flames remain chip damage.
export const mr4GhostDamage={head:34,hands:44,aftershock:34,warp:46,beam:47,
  scatter:34,ring:34,shell:36,sweep:36,chop:44,wave:46,fist:52,burn:5} as const
export type GhostContact=keyof typeof mr4GhostDamage

export const moves={
  head:{name:'頭突き',time:1.7,cd:3},hands:{name:'霊手挟撃',time:2.3,cd:6},
  shot:{name:'霊魂散弾',time:1.9,cd:7},warp:{name:'幽体転移',time:2.4,cd:9},
  absorb:{name:'霊魂吸収',time:3,cd:18},counter:{name:'霊装反撃',time:2.1,cd:12},
  beam:{name:'霊装反撃・反照',time:1.7,cd:0},sword:{name:'霊王雷鳴斬',time:4,cd:0},
  gun:{name:'霊王獄炎銃',time:4.1,cd:0},fist:{name:'霊王の拳',time:5.3,cd:0},
  break:{name:'必殺技阻止',time:5.3,cd:0},stagger:{name:'吸収妨害',time:2,cd:0},
  rage:{name:'霊王覚醒',time:2.5,cd:0}
} as const
export type Move=keyof typeof moves
export const multiples={fist:3,sword:5,gun:7} as const
export type Royal=keyof typeof multiples
export const royalIds=Object.keys(multiples) as Royal[]
export const royal=(id:Move):id is Royal=>id in multiples
export const phase=(t:number,a:number,b:number)=>Math.max(0,Math.min(1,(t-a)/(b-a)))
export const ease=(t:number,a:number,b:number)=>{const u=phase(t,a,b);return u*u*(3-2*u)}
export const envelope=(t:number,a:number,b:number,c:number,d:number)=>ease(t,a,b)*(1-ease(t,c,d))

export const royalFistTrial={
  open:1.50, lock:4.05, impact:4.20,
  crack:120, interrupt:220, weakRadius:5,
  speed:29, halfWidth:.38, breakTime:2.0,
} as const
