import {weatherDemo as demo} from './weather-preview'
import {attachSpace,type SpaceRuntime} from '../src/investigation/space/runtime'
import {spaceDefinitions,spaceId,type SpaceKind} from '../src/investigation/space/definitions'
import {notifyInvestigation} from '../src/investigation/ui/presentation'
import '../src/investigation/space/stage5'

let runtime:SpaceRuntime,k:SpaceKind,notice='',elapsed=0,deadline=120,seedText=''
const {canvas,ctx}=demo
function reset(kind:SpaceKind,level=1000,limit=120,seed='preview-stage8c'){
 demo.reset('thunder');demo.b.clearWeather();k=kind;notice='';elapsed=0;deadline=limit;seedText=seed
 demo.hud.stop();demo.hud.start({anomalies:[{id:spaceId(k),revision:1,kind:'fieldCommon',targetIndex:null}]} as never)
 runtime=attachSpace({arena:demo.arena,battle:demo.b,scene:demo.scene,kind:k,level,strength:1,limit,seed,
  notify:t=>{notice=t;notifyInvestigation({kind:'field',text:t})},sound:cue=>demo.sound(cue,.46),
  gauge:(label,fraction)=>notifyInvestigation({kind:'spaceGauge',label,fraction})})
 runtime.quality(true);demo.camera.reset(demo.b)
}
function wait(s:number,quiet=true){const n=Math.max(0,Math.round(s*60));demo.tick(n,quiet,true);elapsed+=n/60;demo.hud.update(Math.max(0,(deadline-elapsed)*1000))}
function paint(){demo.renderer.render(demo.scene,demo.camera.camera);ctx.drawImage(demo.renderer.domElement,0,0)
 const s=runtime.snapshot()
 ctx.fillStyle='#111321db';ctx.fillRect(0,0,844,55);ctx.fillRect(0,345,844,45);ctx.fillStyle='#f7edff';ctx.font='bold 20px system-ui';ctx.fillText(spaceDefinitions[k].name,12,25)
 ctx.font='14px system-ui';ctx.fillText('怪物異変調査 · '+demo.arena.data.name+'  Lv.'+runtime.stats.level,12,46)
 ctx.fillStyle='#cdecd1';ctx.fillText('HP '+Math.ceil(demo.b.hp)+' ／ 残り '+Math.max(0,deadline-elapsed).toFixed(1)+' 秒',635,30)
 ctx.fillStyle='#fff';ctx.font='bold 17px system-ui';ctx.fillText(notice||spaceDefinitions[k].hint,12,374,820)
 if(k==='miasma')ctx.fillText('瘴気 '+Math.floor(s.gauge)+'%',490,30)
}
reset('rift');paint()
Object.assign(window,{spaceDemo:{reset,wait,paint,state:()=>runtime.snapshot(),demo,canvas,get runtime(){return runtime},get seed(){return seedText}}})
