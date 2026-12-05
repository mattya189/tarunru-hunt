// An opt-in five-second sample of actual display intervals, including long frames.
export class FrameMeter {
  private readonly label=document.createElement('div')
  private intervals:number[]=[]
  private previous=0
  private duration=0

  constructor(host:HTMLElement) {
    this.label.className='frame-meter'
    this.label.hidden=true
    host.append(this.label)
    document.addEventListener('visibilitychange',()=>this.reset())
  }

  reset() {
    this.label.hidden=true
    this.previous=this.duration=0
    this.intervals.length=0
  }

  sample(now:number) {
    if(!this.previous) {
      this.previous=now
      this.label.hidden=false
      this.label.textContent='フレーム計測中…'
      return
    }
    const interval=now-this.previous
    this.previous=now
    this.intervals.push(interval)
    this.duration+=interval
    if(this.duration<5000)return
    const frames=this.intervals.length
    this.intervals.sort((a,b)=>a-b)
    const p95=this.intervals[Math.ceil(frames*.95)-1]
    const slow=this.intervals.filter(ms=>ms>50).length
    this.label.textContent=`${(1000*frames/this.duration).toFixed(1)} FPS · P95 ${p95.toFixed(1)} ms · 50ms超 ${slow}回`
    this.intervals.length=0
    this.duration=0
  }
}
