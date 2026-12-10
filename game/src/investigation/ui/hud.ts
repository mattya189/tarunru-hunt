import type { Quest } from '../quest-generation/generator'
import { clock,describe,el,signals,type Signal } from './presentation'
import { investigationMonster } from '../quest-generation/catalog'
export function investigationHud(volume:()=>number) {
  const root=el('aside','iv-hud'),time=el('strong'), icons=el('div'), note=el('div','iv-message'), gauge=el('label')
  const spaceGauge=el('label','iv-space-meter'),spaceMeter=el('progress')
  spaceMeter.max=1
  const meter=el('progress')
  meter.max=1
  note.setAttribute('role','status')
  root.append(time,icons,note,gauge,spaceGauge)
  document.querySelector('#hud')!.append(root)
  let ctx:AudioContext|undefined
  const unlock=()=>{try {ctx??=new AudioContext();void ctx.resume().catch(()=>{})}catch{}}
  document.addEventListener('click',unlock,{once:true})
  let last=-1,notified=false, expiry=0
  function signal(e:Event) {
    const s=(e as CustomEvent<Signal>).detail
    if('fraction' in s) {
      const label=s.kind==='spaceGauge'?spaceGauge:gauge, bar=s.kind==='spaceGauge'?spaceMeter:meter
      label.replaceChildren()
      if(s.fraction!==null){bar.value=Math.max(0,Math.min(1,s.fraction));label.append(s.label,bar)}
    } else {note.textContent=s.text?(s.kind==='field'?'⚠ 戦場警戒　':'✦ 異変発動　')+s.text:'';expiry=last-3}
  }
  return {
    stop() {
      signals.removeEventListener('change',signal); icons.replaceChildren(); note.textContent='';gauge.replaceChildren();spaceGauge.replaceChildren()
    },
    start(q:Quest) {
      last=-1;notified=false;note.textContent='';gauge.replaceChildren();spaceGauge.replaceChildren()
      icons.replaceChildren(...q.anomalies.map(a=>{
        const info=describe(a)
        const badge=el('span','',info.symbol+' '+info.name)
        badge.title=(a.targetIndex===null?'全対象':investigationMonster(q.battleIds[a.targetIndex]).name)+' · '+info.description
        return badge
      }))
      signals.addEventListener('change',signal)
    },
    update(ms:number) {
      const seconds=Math.ceil(ms/1000)
      if(seconds===last)return
      last=seconds;time.textContent='残り '+clock(seconds)
      root.dataset.danger=seconds<=10?'red':seconds<=30?'yellow':''
      if(note.textContent && seconds<=expiry)note.textContent=''
      if(seconds<=10 && !notified) {
        notified=true
        if(ctx?.state==='running' && volume()>0) {
          const osc=ctx.createOscillator(), gain=ctx.createGain(), now=ctx.currentTime
          osc.frequency.setValueAtTime(780,now);osc.frequency.setValueAtTime(590,now+.14)
          gain.gain.setValueAtTime(.14*volume()/100,now);gain.gain.exponentialRampToValueAtTime(.001,now+.35)
          osc.connect(gain);gain.connect(ctx.destination);osc.start(now);osc.stop(now+.36)
        }
      }
    },
  }
}
