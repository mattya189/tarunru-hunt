import { greatsword, type WeaponData } from '../config'

export const tachiWeapon:WeaponData={...greatsword,name:'太刀',walk:7}
export const moves={
  Slash1:{label:'横斬り',duration:.46,reach:3.2,travel:.12,gain:7,beats:[[.10,.23,28]]},
  Slash2:{label:'斬り上げ',duration:.52,reach:3.2,travel:.20,gain:8,beats:[[.14,.29,34]]},
  Slash3:{label:'踏み込み斬り',duration:.67,reach:3.2,travel:.65,gain:11,beats:[[.21,.39,39]]},
  Leap:{label:'飛翔斬り',duration:.70,reach:3.2,travel:3.5,gain:5,beats:[[.18,.30,24],[.40,.53,36]]},
  TwinMoon:{label:'連月斬',duration:.85,reach:4.5,travel:.80,gain:0,beats:[[.10,.28,63],[.42,.63,106]]},
  CounterMoon:{label:'返し断月斬',duration:.90,reach:4.5,travel:.60,gain:0,beats:[[.10,.23,60],[.25,.40,60],[.53,.72,90]]},
  Whirl:{label:'旋花斬',duration:.58,reach:3.8,travel:0,gain:5,beats:[[.08,.23,28],[.32,.48,38]]},
  Retreat:{label:'散花離脱斬',duration:.55,reach:3.2,travel:-3,gain:8,beats:[[.08,.20,45]]},
  Read:{label:'見切り構え',duration:.26,reach:0,travel:0,gain:0,beats:[]},
  Riposte:{label:'見切り斬り',duration:.46,reach:3.2,travel:1.70,gain:0,beats:[[.08,.24,100]]},
  Miss:{label:'見切り失敗',duration:.65,reach:0,travel:0,gain:0,beats:[]},
  Moon:{label:'断月斬',duration:1.05,reach:4.5,travel:.63,gain:0,beats:[[.105,.25,47],[.34,.49,56],[.57,.77,92]]},
  DrawCut:{label:'抜刀一閃',duration:.50,reach:3.2,travel:3,gain:10,beats:[[.10,.29,45]]},
} as const
export type Technique=keyof typeof moves
export const isMoon=(move?:Technique)=>move==='Moon'||move==='TwinMoon'||move==='CounterMoon'
export function moonRoute(source?:Technique){
  return source==='Slash3'?'TwinMoon':source==='Riposte'?'CounterMoon':'Moon'
}
export function flightRoute(source?:Technique){
  return isMoon(source)?'Retreat':source?.startsWith('Slash')?'Whirl':'Leap'
}
export const flightCooldown=7
export const tachiFollowupGrace=.60
export const tachiDodgeGrace=.65
export type TachiVoice='start'|'normal'|'counter'|'miss'|'moon'|'drawCut'|'hurt'|'lowHp'|'potion'|'victory'|'defeat'
export class TachiCombat {
  ki=0
  action?:Technique
  drawUntil=-1
  drawReady=0
  flightReady=0
  previous?:Technique
  branchUntil=-1
  clearBranch(){this.previous=undefined;this.branchUntil=-1}
  canDraw(elapsed:number){return elapsed<=this.drawUntil && elapsed>=this.drawReady}
  source(elapsed:number,phase:number):Technique|undefined {
    if(!this.action)return elapsed<=this.branchUntil?this.previous:undefined
    const last=moves[this.action].beats.at(-1)
    return last && phase>last[1]?this.action:undefined
  }
  nextCombo=0
  comboUntil=-1
  beat=-1
  paid=false
  targets=new Set<object>()
  lastDefense=0
  endVoice=false
  readonly metrics={attempts:0,counters:0,moons:0,draws:0,normalDamage:0,specialDamage:0}
  voice(event:TachiVoice) { window.dispatchEvent(new CustomEvent('tachi-voice',{detail:{event}})) }
  gain(points:number){this.ki=Math.min(100,this.ki+points)}
  begin(action:Technique){
    this.clearBranch();this.action=action; this.beat=-1;this.paid=false;this.targets.clear()
    if(action==='Read')this.metrics.attempts++
    if(isMoon(action)){this.ki-=60;this.metrics.moons++;this.voice('moon')}
    if(action==='DrawCut'){this.metrics.draws++;this.voice('drawCut')}
    if(action.startsWith('Slash'))this.voice('normal')
    if(action!=='Read' && action!=='Miss')this.drawUntil=-1
  }
}
