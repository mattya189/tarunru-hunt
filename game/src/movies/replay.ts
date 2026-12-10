import { assetBase } from '../content/asset-url'
import { battleStep, type Battle, type BattleInput } from '../battle'
import type { HuntCamera } from '../camera'
import type { Effects } from '../effects'
import type { HuntMovie } from './catalog'

const bits={
  attack:1, charge:2, guard:4, dodge:8, skill:16, siphon:32,
  deathline:64, blood:128, mark:256, potion:512, lock:1024, focus:2048, scatter:4096, analyze:8192, condense:16384, pause:0,
} as const
const length=8
const endTicks=180

export class MovieReplay {
  private offset=-length
  private run=0
  private seed:number
  private readonly input:BattleInput
  private taps=0
  private held=0
  private x=0
  private y=0
  private lock=-1
  tick=0
  paused=false
  ended=false
  axisX=0
  axisY=0
  private flash=new Map<string,number>()

  constructor(readonly movie:HuntMovie,private readonly data:DataView,private readonly startingSeed:number,readonly endingHp:number) {
    this.seed=startingSeed
    this.input={
      legacyMimic:true,
      movement:out=>{out.x=this.x/127;out.y=this.y/127},
      has:key=>!!(this.taps&bits[key]),
      held:key=>!!(this.held&bits[key]),
      take:key=>{const bit=bits[key];const hit=!!(this.taps&bit);this.taps&=~bit;return hit},
      clearCombatBuffer:()=>{this.taps&=bits.guard|bits.potion},
      updateGestures:()=>{},cancelGestures:()=>{},takeChargeCancel:()=>false,takeChargeRelease:()=>false,
    }
  }

  reset() {
    this.offset=-length
    this.run=this.tick=this.taps=this.held=this.x=this.y=this.axisX=this.axisY=0
    this.lock=-1
    this.paused=this.ended=false
    this.seed=this.startingSeed
    this.flash.clear()
  }

  lit(key:string) { return (this.flash.get(key)??0)>this.tick }

  private next() {
    if(!this.run) {
      const i=this.offset+=length
      this.run=this.data.getUint8(i)
      this.x=this.data.getInt8(i+1);this.y=this.data.getInt8(i+2)
      this.lock=this.data.getInt8(i+7)
    }
    this.run--
    this.taps=this.data.getUint16(this.offset+3,true)
    this.held=this.data.getUint16(this.offset+5,true)
  }

  advance(battle:Battle,camera:HuntCamera,fx:Effects) {
    if(this.paused || this.ended) return
    const original=Math.random
    // FX and monster AI both draw from the same seeded sequence as the recording.
    const oldLimit=fx.limit
    Math.random=()=>((this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0)/4294967296)
    fx.limit=6
    try {
      if(this.tick<this.movie.ticks) {
        this.next()
        const hitstop=this.lock===-2
        if((fx.hitstop>battleStep/2)!==hitstop) throw new Error('ムービーの戦闘記録が一致しなかった。')
        if(hitstop) fx.hitstop=Math.max(0,fx.hitstop-battleStep)
        else {
          if(this.lock>=0) battle.selectLockTarget(battle.targetControlModels[this.lock])
          this.axisX=this.x/127; this.axisY=this.y/127
          const used=this.taps|this.held
          for(const [key,bit] of Object.entries(bits)) if(used&bit) {
            const button=key==='siphon'?'attack':key==='blood'||key==='deathline'?'charge':key
            this.flash.set(button,this.tick+8)
          }
          battle.update(battleStep,this.input,camera.yaw)
        }
      } else {
        this.axisX=this.axisY=this.taps=this.held=0
        battle.update(battleStep,this.input,camera.yaw)
      }

      camera.update(battleStep,battle,0,fx.shake)
      fx.update(battleStep,p=>p.project(camera.camera))
      this.tick++
      if(this.tick===this.movie.ticks && (battle.outcome!=='victory'||Math.abs(battle.hp-this.endingHp)>.01))
        throw new Error('ムービーの討伐結果が一致しなかった。')
      if(this.tick>=this.movie.ticks+endTicks) this.ended=true
    } finally {
      Math.random=original
      fx.limit=oldLimit
    }
  }
}

export async function loadMovie(movie:HuntMovie) {
  const result=await fetch(assetBase+'movies/'+movie.id+'.json')
  if(!result.ok) throw new Error('ムービーを読み込めなかった。')
  const {version,seed,ticks,lastHp,data}=await result.json()
  if(version!==1||ticks!==movie.ticks||!Number.isInteger(seed)||!Number.isFinite(lastHp)||typeof data!=='string'||data.length>80000)
    throw new Error('ムービーのファイル形式が正しくない。')
  const bytes=Uint8Array.from(atob(data),char=>char.charCodeAt(0))
  if(!bytes.length||bytes.length%length) throw new Error('ムービーの記録が途中で終わっている。')
  let total=0
  for(let i=0;i<bytes.length;i+=length) {
    const lock=bytes[i+7]
    if(!bytes[i]||(lock>2&&lock!==254&&lock!==255)) throw new Error('ムービーの入力記録が正しくない。')
    total+=bytes[i]
  }
  if(total!==ticks) throw new Error('ムービーの記録時間が一致しなかった。')
  return new MovieReplay(movie,new DataView(bytes.buffer),seed,lastHp)
}
