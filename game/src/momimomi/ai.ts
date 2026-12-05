import type { Vector3 } from 'three'
import { flatDistance } from '../math'
import { moves,ordinary,type AttackMove,type Move } from './config'
import { nearest,type LeafField } from './fields'
type Situation={p:Vector3,m:Vector3,v:Vector3,fields:LeafField[],rage:boolean,hp:number,clock:number,previous?:Move,ready:Map<Move,number>,guard:number,dodge:number,casting:boolean,drinking:boolean,echoMoves:(Move|undefined)[],linksReady:boolean,radius:number,rng:()=>number,walk:number}
const combos:Partial<Record<Move,AttackMove[]>>={hunt:['links','hands'],beam:['rush'],hide:['combo'],summon:['beam'],autumn:['links']}
export function choose(s:Situation){
  const d=flatDistance(s.p,s.m), near=nearest(s.fields,s.p),at=near[0]?flatDistance(near[0].p,s.p):Infinity
  const nearBoss=nearest(s.fields,s.m).slice(0,3),edge=s.radius-Math.hypot(s.p.x,s.p.z)
  let result:AttackMove|undefined,best=0
  for(const id of ordinary){
    if(id===s.previous || (s.ready.get(id)??0)>s.clock)continue
    let weight=moves[id][3]
    switch(id){
      case 'combo':weight*=d<4.8?3.6:0;break
      case 'rush':weight*=d<20?1.35:.48;break
      case 'cutter':weight*=d<23?1.4:.22;break
      case 'hands':weight*=at<8?1.7:.25;break
      case 'links':if(!s.linksReady)continue;weight*=at<10?1.4:.6;break
      case 'hunt':weight*=(d>9?1.8:1)*(s.v.length()>.8?1.35:1);break
      case 'beam':weight*=d>8?2.1:.85;break
      case 'hide':if(!nearBoss.some(f=>flatDistance(f.p,s.p)<6+4*s.walk) || s.echoMoves.some(Boolean))continue;weight*=d>9?2.8:1.2;break
      case 'autumn':if(!near[0]||at>near[0].r+s.walk*1.38 || s.echoMoves.some(Boolean))continue;weight*=s.hp<.73?2.1:.68;break
    }
    if((id==='beam'||id==='hands')&&(s.drinking||s.casting))weight*=1.45
    if(id==='links'||id==='hunt')weight*=1+s.guard*.6+s.dodge*.35
    if(id==='hunt'&&edge<4)weight*=.5
    if(combos[s.previous!]?.includes(id))weight*=1.65
    if(s.echoMoves.includes(id))weight*=.65
    // Rotate the pressure as unused moves become viable again. Recent choices lose relative weight.
    const since=s.clock-((s.ready.get(id)??(moves[id][2]-5))-moves[id][2])
    weight*=Math.min(3.5,.62+since/16)
    if(s.previous==='summon'&&id==='beam')weight*=3
    const score=weight*(.4+1.55*s.rng())
    if(score>best){best=score;result=id}
  }
  return result
}

export function echoAlternative(distance:number,hasFields:boolean,avoid:Move|undefined,rng:()=>number):AttackMove{
  const options:AttackMove[]=['cutter']
  if(distance<18)options.push('rush')
  if(distance<5.5)options.push('combo')
  if(hasFields)options.push('hands','beam')
  const distinct=options.filter(move=>move!==avoid)
  const choices=distinct.length?distinct:options
  return choices[Math.floor(rng()*choices.length)]
}
