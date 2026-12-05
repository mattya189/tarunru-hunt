import type { MonsterData } from '../config'
import type { HunterId } from '../rankings'

export const dosPou:MonsterData={
  id:'dos-pou',name:'ドスπ・na・ポウ',fieldId:'FIELD_006',model:'models/dos-pou/model.glb',
  hp:1560,speed:4.25,power:1,scale:1.28,yawOffset:0,footOffset:0,radius:1.2,metallic:true,
  parts:[
    {name:'顔',bone:'Head_Sculpt',offset:[0,1.05,.33],radius:.88,multiplier:1.12,stagger:0},
    {name:'車体',bone:'Chassis',offset:[0,.52,0],radius:.85,multiplier:1,stagger:0},
  ],
  motions:{},
  ai:{wake:32,turnSpeed:5.8,stagger:Infinity,topple:Infinity,enabledAttacks:[]},
  rage:{hpRatio:0,speed:1.85,tempo:1,chainDelay:0},
}

export const earthDosPou:MonsterData={
  ...dosPou,id:'earth-dos-pou',hp:2240,power:1.10,
}
export const mr4TempleDosPou:MonsterData={
  ...dosPou,id:'emperor-mr4-temple-dos-pou',fieldId:'FIELD_002',hp:760,
}
export const earthPouTuning={
  attackTempo:1.55,
  chargeBalls:2,
  targetSeconds:70,
  // Local matchup tuning only. The event and other bosses use unmodified hunter damage.
  hunterDamage:{greatsword:.87,flare:1.025,reaper:.97,prankster:1.30,mimic:.44,sniper:1,naganotama:1,tachi:1} satisfies Record<HunterId,number>,
} as const
export const isDosPou=(data:MonsterData)=>data.id===dosPou.id || data.id===earthDosPou.id || data.id===mr4TempleDosPou.id

export const pou:MonsterData={
  ...dosPou,id:'pou-minion',name:'π・na・ポウ',scale:.48,radius:.46,
  parts:[
    {name:'顔',bone:'Head_Sculpt',offset:[0,.9,.24],radius:.92,multiplier:1,stagger:0},
    {name:'車輪',bone:'Chassis',offset:[0,.36,0],radius:.85,multiplier:1,stagger:0},
  ],
}

export const rage={first:18,duration:8,cycle:24} as const
export const topple={duration:2.05,threshold:44,breakOpening:3.05} as const
export const attackRange={escortRush:.93,crossRush:1.02,bossRush:1.86,shield:4.56,ball:1.13} as const
export const pouMoves={
  relay:{label:'親分、そこです！',windup:.88,damage:28,followup:33,recovery:1.4},
  cross:{label:'十字車輪',windup:.89,damage:30,recovery:1.5},
  shield:{label:'親分の盾',windup:1.09,damage:33,recovery:1.55},
  feint:{label:'空パス',windup:1.47,damage:29,recovery:1.25},
  ultimate:{label:'ぐるぐる感電回し',assemble:1.0,pass:.57,aim:1.12,radius:4.2,passDamage:27,damage:37,recovery:2.7},
} as const
export type PouMove=keyof typeof pouMoves

export function rageAt(elapsed:number) {
  return elapsed>=rage.first && (elapsed-rage.first)%rage.cycle<rage.duration
}
