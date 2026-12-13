// Browser integration with the dev balance harness. AI/HP and replay smoke test,
// With SYNC, two isolated pages use real RTC links with an accelerated battle clock.
import {Link} from '../src/online/network'
let transport,replica,received=0
export async function pair(offer){
  const host=!offer
  transport=new Link(host?'1':'0','test',JSON.parse(import.meta.env.VITE_TEST_ICE),host,p=>{
    if(!replica||p.encounter!==replica.boss.monster.data.id)return
    if(p.type==='frame')received++
    replica.receive('0',p)
    replica.frame(.01,0)
  },()=>{})
  if(offer)await transport.remote(offer)
  return transport.local()
}
export const answer=signal=>transport.remote(signal)
export const ready=()=>transport.ready
export function state(){
  const {boss,tick,seats}=replica
  return {hp:boss.bossHp,tick,state:boss.bossState,players:seats.map(s=>s.b.hp),received}
}
import {catalog,scaled} from '../src/online/catalog'
import {Hunt} from '../src/online/hunt'
import {Battle} from '../src/battle'
import {HunterModel} from '../src/hunter'
import {greatsword} from '../src/config'
import {Controls} from '../src/input'
import {playableHunters} from '../src/rankings'
import {FlareModel} from '../src/flare/model'
import {ReaperModel} from '../src/reaper/model'
import {loadMeganesama} from '../src/mimic/meganesama'
const assert=(v,m)=>{if(!v)throw Error(m)}
export const ids=()=>[...catalog('random','all',true).keys()]
export async function check(id,hunter='greatsword',guest=false){
  replica?.close();replica=undefined;received=0
  const api=window.huntBalance
  const data=catalog('random','all',true).get(id)
  await api.load(id,scaled(data,2))
  const {battle:boss,fx}=await api.equip('greatsword')
  const seats=[]
  const party=['greatsword',hunter].map((hunter,i)=>({id:String(i),profile:{hunter,name:'seat'+i}}))
  for(const {profile:{hunter:k}} of party){
    const model=new HunterModel()
    if(k==='tachi')await model.prepareTachi()
    if(k==='sniper')await model.prepareSniper()
    const seat=new Battle(boss.monster,model,boss.field,fx,greatsword)
    seat.selectHunter(k==='flare'?await FlareModel.load(true):undefined,k==='reaper'?await ReaperModel.load():undefined,
      k==='prankster',k==='mimic'?await loadMeganesama():undefined,k==='sniper',k==='naganotama',k==='tachi')
    seat.reset()
    seats.push(seat)
  }
  boss.reset()
  const frames=[]
  let baseline,confirmedHP
  const net={host:!guest,room:{self:guest?'1':'0',host:'0'},peers:new Map([['1',{ready:true,offset:0,rtt:20}]]),send:(p,fast)=>{
    if(guest)return
    if(transport)transport.send({...p,encounter:id},fast)
    if(p.v)confirmedHP=p.v.hp
    if(!p.state)return
    const state=JSON.parse(JSON.stringify(p.state))
    if(p.type==='base')baseline=state
    if(p.type==='frame')assert(baseline?.t===p.base,'delta missing base')
    frames.push(p.type==='frame'?{...baseline,...state}:state)
  }}
  const h=new Hunt(boss,seats,party,new Controls(),net,fx,()=>{},e=>{throw Error(e)})
  if(guest){replica=h;return}
  const max=boss.bossHp
  assert(max===Math.round(data.hp*1.9),id+' hp '+max)
  const remote=seats[1],targets=new Set()
  let seq=0
  const edge=(down,action)=>h.receive('1',{type:'edge',seq:++seq,action,down,time:performance.now()})
  for(let i=0;i<390&&!h.done;i++){
    if(i===2||i===175)edge(true,'lock')
    if(i%35===1||i%35===2){
      const a=i<210?'attack':i<270?'skill':i<310?'dodge':'guard'
      edge(i%35===1,a)
    }
    if(i<140){remote.p.copy(boss.m);remote.p.z+=boss.monster.data.radius+1.1}
    h.frame(1/30,Math.PI)
    if(transport&&i%4===0)await new Promise(r=>setTimeout(r,5))
    targets.add(boss.coopTarget)
    assert(Number.isFinite(boss.bossHp+boss.m.x+boss.m.z+remote.hp),id+' NaN')
    assert(seats.every(b=>b.bossHp===boss.bossHp)&&confirmedHP===boss.bossHp,id+' diverged')
  }
  const damage=h.seats[1].stats.damage
  assert(frames.length>25&&frames.every(f=>f.players.length===2&&f.models.length>0),'missing state')
  if(transport)h.resync('1')
  const final={hp:boss.bossHp,tick:h.tick,state:boss.bossState,players:seats.map(b=>b.hp)}
  h.close()
  return {id,hunter,final,damage,targets:targets.size,frames:frames.length,hp:max}
}
export const hunters=playableHunters
