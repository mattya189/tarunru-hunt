import type { Vector3 } from 'three'
import { flatDistance } from '../math'

type Step = 'move' | 'attack' | 'dodge' | 'guard' | 'just' | 'hunt'

// Only the event has guided actions. Victory always comes from defeating the monster.
export class KogobonPractice {
  private step:Step='move'
  private rolled=false
  private feedback=''
  private feedbackUntil=0
  private huntAt=0

  constructor(private readonly spawn:Vector3) {}

  get control() {
    return this.feedback || this.step==='hunt' || this.step==='just' ? '' : this.step
  }
  get waiting() { return this.step==='move' || this.step==='attack' || this.step==='just' }
  get drill() {
    return this.step==='dodge' ? 'slam' : this.step==='guard' ? 'scream' : undefined
  }

  update(time:number,position:Vector3,hit:boolean) {
    if(this.step==='just' && time>=this.huntAt) {
      this.step='hunt'
      this.feedback='コウゴボンを討伐しよう！'
      this.feedbackUntil=time+2
    }
    if(time>=this.feedbackUntil)this.feedback=''
    if(this.step==='move' && flatDistance(position,this.spawn)>=1)this.step='attack'
    if(this.step==='attack' && hit)this.step='dodge'
  }
  begin() { this.rolled=false; this.feedback='' }
  dodge() { this.rolled=true }

  impact(time:number,result:'guarded'|'hit'|'parried'|false) {
    if(!this.drill)return
    this.feedbackUntil=time+1.65
    if(this.step==='dodge') {
      if(this.rolled && result===false) {
        this.feedback='回避成功！　次はガード'
        this.step='guard'
      } else this.feedback='円が出たら横に回避しよう'
    } else if(result!=='guarded') {
      this.feedback='扇形の中で咆哮を受け止めよう'
    } else {
      this.feedback='ガード成功！'
      this.step='just'
      this.huntAt=this.feedbackUntil+5
    }
  }

  prompt(touch:boolean) {
    if(this.feedback)return this.feedback
    switch(this.step) {
      case 'move': return '1/5　'+(touch?'スティック':'WASD')+'で近づこう'
      case 'attack': return '2/5　近づいて'+(touch?'光るボタン':'J')+'で攻撃を当てよう'
      case 'dodge': return '3/5　円が出たら'+(touch?'横に回避':'左右キー ＋ Spaceで回避')
      case 'guard': return '4/5　扇形の中で'+(touch?'ガード':'L')+'を長押し'
      case 'just': return '5/5　ジャストガード（説明のみ）　攻撃が当たる直前に'+(touch?'ガード':'L')+'を押すとダメージとスタミナ消費が減るよ'
      case 'hunt': return ''
    }
  }
}
