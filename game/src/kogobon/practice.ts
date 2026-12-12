import type { Vector3 } from 'three'
import { flatDistance } from '../math'

type Step = 'move' | 'attack' | 'dodge' | 'guard' | 'just' | 'hunt'

// Only the event has guided actions. Victory always comes from defeating the monster.
export class KogobonPractice {
  private step:Step='move'
  private rolled=false
  private feedback=''
  private feedbackUntil=0
  private cue=false

  constructor(private readonly spawn:Vector3) {}

  get control() {
    return this.feedback || this.step==='hunt' ? '' : this.step==='just' ? 'guard' : this.step
  }
  get waiting() { return this.step==='move' || this.step==='attack' }
  get drill() {
    return this.step==='dodge' ? 'slam' : this.step==='guard'||this.step==='just' ? 'scream' : undefined
  }

  update(time:number,position:Vector3,hit:boolean) {
    if(time>=this.feedbackUntil)this.feedback=''
    if(this.step==='move' && flatDistance(position,this.spawn)>=1)this.step='attack'
    if(this.step==='attack' && hit)this.step='dodge'
  }
  begin() { this.rolled=false; this.cue=false; this.feedback='' }
  dodge() { this.rolled=true }
  signal() { if(this.step==='just')this.cue=true }

  impact(time:number,result:'guarded'|'hit'|'parried'|false,precise=false) {
    if(!this.drill)return
    this.feedbackUntil=time+1.65
    this.cue=false
    if(this.step==='dodge') {
      if(this.rolled && result===false) {
        this.feedback='回避成功！　次はガード'
        this.step='guard'
      } else this.feedback='円が出たら横に回避しよう'
    } else if(result!=='guarded') {
      this.feedback='扇形の中で咆哮を受け止めよう'
    } else if(this.step==='guard') {
      this.feedback='ガード成功！　一度ボタンを離そう'
      this.step='just'
    } else if(precise) {
      this.feedback='ジャストガード成功！　あとは討伐しよう'
      this.step='hunt'
    } else this.feedback='通常ガードだよ。次はもう少し遅く押そう'
  }

  prompt(touch:boolean) {
    if(this.feedback)return this.feedback
    switch(this.step) {
      case 'move': return '1/5　'+(touch?'スティック':'WASD')+'で近づこう'
      case 'attack': return '2/5　近づいて'+(touch?'光るボタン':'J')+'で攻撃を当てよう'
      case 'dodge': return '3/5　円が出たら'+(touch?'横に回避':'左右キー ＋ Spaceで回避')
      case 'guard': return '4/5　扇形の中で'+(touch?'ガード':'L')+'を長押し'
      case 'just': return this.cue ? (touch?'今！ ガードを押そう':'今！ Lを押そう') : '5/5　ジャストガード　扇形の中で「今！」を待とう'
      case 'hunt': return ''
    }
  }
}
