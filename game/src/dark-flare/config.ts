import { tidebeast, type MonsterData } from '../config'
import { pou } from '../dos-pou/config'
import { kabamagia } from '../kabamagia/config'
import { kouencho } from '../kouencho/config'
import { variant } from '../revotenshi/config'
import { earthTarunruVariant, tarunruVariant } from '../starfell/config'
import type { HunterId } from '../rankings'

export const darkFlare:MonsterData={
  id:'earth-dark-flare',name:'闇堕ちフレア',fieldId:'FIELD_008',model:'',
  hp:3200,speed:3.9,power:1,scale:1,yawOffset:0,footOffset:0,radius:.65,
  parts:[
    {name:'頭',bone:'head',offset:[0,0,0],radius:.47,multiplier:1.12,stagger:0},
    {name:'体',bone:'mouth',offset:[0,-.43,0],radius:.71,multiplier:1,stagger:0},
  ],
  motions:{idle:{clip:'Idle'},walk:{clip:'Run'},run:{clip:'Run'},special:{clip:'Flare3'},special_01:{clip:'Flare3'},beamPrep:{clip:'EnergyShot'},beamFire:{clip:'Flare2'},spin:{clip:'Dodge'},defeat:{clip:'Hit'}},
  ai:{wake:55,turnSpeed:6,stagger:Infinity,topple:Infinity,enabledAttacks:[]},
  rage:{hpRatio:.25,speed:1.12,tempo:1.16,chainDelay:0},
}
export const darkFlareOnslaught:MonsterData={...darkFlare,id:'dark-flare-onslaught'}
export const isDarkFlare=(data:MonsterData)=>data.id===darkFlare.id||data.id===darkFlareOnslaught.id
export const darkFlareExtraChance=.40
export const rollDarkFlareExtra=(random=Math.random)=>random()<darkFlareExtraChance
const summonBases=[kabamagia,pou,variant,kouencho,tarunruVariant,tidebeast] as const
// The six summons are fragments, not full-HP quest targets. Ratios preserve the
// original budget against the current solo HP baseline while inheriting future changes.
const summonHp=[660,280,550,460,620,520] as const
const referenceSoloHp=[3050,280,4100,4500,2800,3000] as const
export function createDarkFlareSummons(soloCatalog:readonly MonsterData[]=[]):MonsterData[]{
  return summonBases.map((base,i)=>{
    const solo=i===1?undefined:soloCatalog.find(m=>m.id===(i===4?earthTarunruVariant.id:base.id)&&m.soloImpactTuned)
    const hp=Math.max(1,Math.round(summonHp[i]*(solo?.hp??referenceSoloHp[i])/referenceSoloHp[i]))
    return {...base,...solo,fieldId:darkFlare.fieldId,hp,soloImpactTuned:i===1?undefined:true,soloPaceHpBefore:undefined,
      // Keep support Pou small and mechanically distinct from its Dos leader.
      ...(i===1?{scale:.60,radius:.54,parts:base.parts.map(part=>({...part,radius:part.radius*1.45}))}:{})}
  })
}
export const darkFlareSummons=createDarkFlareSummons()
export const darkFlareTuning={
  targetSeconds:130,
  hunterDamage:{greatsword:1.24,flare:1.19,reaper:.98,prankster:1.92,mimic:1.29,sniper:2.38,naganotama:.94,tachi:1} satisfies Record<HunterId,number>,
}
export const darkFlareMoves={
  bolt:{label:'黒魔弾',wind:.58,rest:.76,damage:13},
  ember:{label:'黒残火',wind:.84,rest:1.08,damage:22},
  flare:{label:'堕天フレア',wind:1.5,rest:1.6,damage:38},
  cross:{label:'宵十字',wind:1.0,rest:1.01,damage:24},
  mine:{label:'黒星刻印',wind:1.22,rest:1.10,damage:27},
} as const
