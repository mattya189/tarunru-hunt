import { greatsword, type WeaponData } from '../config'

export const tachiWeapon:WeaponData={...greatsword,name:'太刀',walk:7}
export const moves={
  Slash1:{label:'横斬り',duration:.46,reach:3.2,travel:.12,gain:7,beats:[[.10,.23,28]]},
  Slash2:{label:'斬り上げ',duration:.52,reach:3.2,travel:.20,gain:9,beats:[[.14,.29,34]]},
  Slash3:{label:'踏み込み斬り',duration:.67,reach:3.2,travel:.65,gain:12,beats:[[.21,.39,42]]},
  Read:{label:'見切り構え',duration:.26,reach:0,travel:0,gain:0,beats:[]},
  Riposte:{label:'見切り斬り',duration:.46,reach:3.2,travel:1.70,gain:0,beats:[[.08,.24,100]]},
  Miss:{label:'見切り失敗',duration:.65,reach:0,travel:0,gain:0,beats:[]},
  Moon:{label:'断月斬',duration:1.05,reach:4.5,travel:.63,gain:0,beats:[[.105,.25,50],[.34,.49,60],[.57,.77,100]]},
  DrawCut:{label:'抜刀一閃',duration:.50,reach:3.2,travel:3,gain:10,beats:[[.10,.29,45]]},
} as const
export type Technique=keyof typeof moves
export type TachiVoice='start'|'normal'|'counter'|'miss'|'moon'|'drawCut'|'hurt'|'lowHp'|'potion'|'victory'|'defeat'
export class TachiCombat {
  ki=0
  action?:Technique
  drawUntil=-1
  drawReady=0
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
    this.action=action; this.beat=-1;this.paid=false;this.targets.clear()
    if(action==='Read')this.metrics.attempts++
    if(action==='Moon'){this.ki-=60;this.metrics.moons++;this.voice('moon')}
    if(action==='DrawCut'){this.metrics.draws++;this.voice('drawCut')}
    if(action.startsWith('Slash'))this.voice('normal')
    if(action!=='Read' && action!=='Miss')this.drawUntil=-1
  }
}
