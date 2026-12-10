import { Scene, Vector3, WebGLRenderer } from 'three'
import { Arena } from '../src/world'
import { fieldFor, type FieldId } from '../src/fields'
import { Battle,battleStep } from '../src/battle'
import { MultiBattle } from '../src/multi-battle'
import { HuntCamera } from '../src/camera'
import { tidebeast,greatsword } from '../src/config'
import { MonsterModel } from '../src/monster-model'
import { HunterModel } from '../src/hunter'
import { Effects } from '../src/effects'
import type { BattleAudio,SoundCue } from '../src/battle-audio'
import { Controls } from '../src/input'
import { attachWeather,type WeatherRuntime } from '../src/investigation/weather/runtime'
import { weatherDefinitions,weatherKinds,weatherId,type WeatherKind } from '../src/investigation/weather/definitions'
import { investigationHud } from '../src/investigation/ui/hud'
import { notifyInvestigation } from '../src/investigation/ui/presentation'
import '../src/investigation/weather/stage5'

const canvas=document.querySelector<HTMLCanvasElement>('#capture')!, ctx=canvas.getContext('2d')!
const renderer=new WebGLRenderer({canvas:document.querySelector<HTMLCanvasElement>('#gpu')!,antialias:false,preserveDrawingBuffer:true})
renderer.setSize(844,390,false)
const scene=new Scene(), hunter=new HunterModel(),monster=await MonsterModel.load(tidebeast)
let audio:AudioContext|undefined, destination:MediaStreamAudioDestinationNode|undefined
let audioActive=false
const sounds=new Map<string,AudioBuffer>()
const cues=['earth-slam','shockwave','beam-release','air-pressure','crystal','sword-light','guard-hit','hit-player','dodge']
function sound(cue:SoundCue,gain=.34){
  const data=sounds.get(cue)
  if(!audio||!destination||!audioActive||!data)return
  const source=audio.createBufferSource(), mix=audio.createGain()
  source.buffer=data;mix.gain.value=gain;source.connect(mix).connect(destination)
  source.onended=()=>{source.disconnect();mix.disconnect()}
  source.start()
}
async function prepareAudio(){
  if(!audio){
    audio=new AudioContext();destination=audio.createMediaStreamDestination()
    await Promise.all(cues.map(async c=>{
      const r=await fetch('/audio/sfx/'+c+'.wav')
      if(r.ok)sounds.set(c,await audio!.decodeAudioData(await r.arrayBuffer()))
    }))
  }
  await audio.resume()
}
const fx=new Effects({play: (cue:SoundCue)=>sound(cue,.25)} as unknown as BattleAudio)
const joystick={value:{x:0,y:0},reset(){this.value.x=this.value.y=0}}
const input=new Controls(canvas,joystick as never)
input.enabled=true
const hud=investigationHud(()=>0)
scene.add(hunter.root,monster.root,fx.root)
let arena:Arena, b:Battle, camera:HuntCamera, w:WeatherRuntime, ally:MonsterModel|undefined, third:MonsterModel|undefined
let baseFog:Scene['fog'],baseBackground:Scene['background'],baseSun:number,baseSunColor:number
let kind:WeatherKind='thunder', demoTime=0, guide='', status='', elapsedBefore=0

async function field(id:FieldId){
  if(arena?.data.id===id)return
  b?.clearWeather(); arena?.deactivate()
  arena=new Arena(fieldFor(id))
  await arena.prepare();arena.activate(scene)
  baseFog=scene.fog;baseBackground=scene.background;baseSun=arena.sun.intensity;baseSunColor=arena.sun.color.getHex()
  b=new Battle(monster,hunter,arena,fx,greatsword)
  camera=new HuntCamera(arena);camera.setArena(arena);camera.resize(844,390)
}
async function group(count=2){
  b.clearWeather()
  ally??=await MonsterModel.load(tidebeast)
  scene.add(ally.root)
  const actors=[new Battle(monster,hunter,arena,fx,greatsword),new Battle(ally,hunter,arena,fx,greatsword)]
  if(count===3){
    third??=await MonsterModel.load(tidebeast);scene.add(third.root)
    actors.push(new Battle(third,hunter,arena,fx,greatsword))
  }else third?.root.removeFromParent()
  b=new MultiBattle(actors,tidebeast,[[-5,-9],[5,-9],[0,-12]],hunter,arena,fx,greatsword)
  return actors
}
function solo(){
  b.clearWeather()
  ally?.root.removeFromParent();third?.root.removeFromParent()
  b=new Battle(monster,hunter,arena,fx,greatsword)
}
function warp(x:number,z:number){b.p.set(x,0,z);arena.resolve(b.p,.44)}
function attach(k:WeatherKind,l=1000,t=1){
  kind=k
  w=attachWeather({kind:k,level:l,strength:l>=1000?3:1,seed:'weather-deluxe-capture',targetCount:t,battle:b,arena,scene,
    notify:n=>{status=n.text;notifyInvestigation({kind:'field',text:n.text})},
    sound:k=>sound(k==='meteors'?'earth-slam':k==='thunder'||k==='rain'?'beam-release':k==='frost'?'crystal':'air-pressure',.50)})
  w.quality(true)
}
function reset(k:WeatherKind,level=1000,preview=false) {
  input.clear();input.enabled=true;joystick.reset()
  b.reset()
  warp(0,5.5)
  b.m.set(0,0,-Math.min(arena.radius-2,19));arena.resolve(b.m,1.04)
  demoTime=0;status='';guide='';elapsedBefore=0
  hud.stop()
  hud.start({anomalies:[{id:weatherId(k),revision:2,kind:'fieldCommon',targetIndex:null}]} as never)
  attach(k,level)
  camera.reset(b)
  if(preview && (k==='frost'||k==='meteors'||k==='rain')){camera.camera.fov=64;camera.camera.updateProjectionMatrix()}
  else {camera.camera.fov=49;camera.camera.updateProjectionMatrix()}
}
function paint(){
  renderer.render(scene,camera.camera)
  ctx.drawImage(renderer.domElement,0,0)
  ctx.fillStyle='#06111de8';ctx.fillRect(0,0,844,68);ctx.fillRect(0,345,844,45)
  ctx.fillStyle='#b9e9f8';ctx.font='bold 14px system-ui';ctx.fillText('怪物異変調査 / 第8段階A · '+arena.data.name,15,22)
  ctx.font='bold 23px system-ui';ctx.fillStyle='#fff'
  const badge=document.querySelector('.iv-hud span')?.textContent??weatherDefinitions[kind].name
  ctx.fillText(badge,15,53)
  ctx.font='bold 17px system-ui';ctx.fillStyle='#ffe496';ctx.fillText(status||'タルンルソルク',205,52,420)
  ctx.fillStyle='#263f4a';ctx.fillRect(645,18,174,9);ctx.fillStyle='#70e4ad';ctx.fillRect(645,18,174*b.hp/b.weapon.hp,9)
  ctx.fillStyle='#dce7f4';ctx.font='14px system-ui';ctx.fillText('HP '+Math.ceil(b.hp)+' · '+demoTime.toFixed(1)+'s',645,50)
  ctx.font='17px system-ui';ctx.fillStyle='#fff';ctx.fillText(guide||weatherDefinitions[kind].hint,15,374,814)
}
function key(code:string,down:boolean) { window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,cancelable:true})) }
function tick(n=1,quiet=false,visual=false){
  for(let i=0;i<n;i++){
    if(fx.hitstop>0)fx.hitstop=Math.max(0,fx.hitstop-battleStep)
    else {
      if(quiet&&b.bossState==='idle')(b as unknown as {bt:number}).bt=0
      input.atStep(performance.now());b.update(battleStep,input,camera.yaw);input.endFrame();input.atStep()
    }
    demoTime+=battleStep
    if(visual){camera.update(battleStep,b,0,fx.shake);arena.updateScenery(battleStep,30);fx.update(battleStep,p=>p.project(camera.camera))}
  }
}
const seconds=()=>({document:demoTime, elapsed:b.elapsed})
async function record(){
  await prepareAudio()
  const stream=canvas.captureStream(0),track=stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack
  stream.addTrack(destination!.stream.getAudioTracks()[0])
  const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:1400000})
  const chunks:Blob[]=[]
  const ended=new Promise<void>(resolve=>{recorder.onstop=()=>resolve()})
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
  let warning=false,active=false,end=false, moved=false, action=0, frames=0
  audioActive=true;recorder.start()
  while(frames++<285 && !b.outcome){
    const s=w.snapshot()
    if(s.stage===1){warning=true}
    if(s.stage===2){active=true}
    if(s.stage===1&&s.strikeAt-s.time<.77 && ['thunder','meteors','heat'].includes(kind)&&!moved){
      guide='攻略実演 · 予告の輪から横に抜ける'
      key('KeyD',true);action=12;moved=true
    }
    if(s.stage===2&&kind==='frost'&&!moved){
      guide='攻略実演 · 氷床の中でだけ、入力を離すと短く滑る'
      key('KeyD',true);action=7;moved=true
    }
    if(s.stage===2&&kind==='rain'&&!moved){
      guide='攻略実演 · 青白い感電床から離れ、無害な水たまりには入れる'
      key('KeyD',true);action=17;moved=true
    }
    if(s.stage===2&&kind==='gale'&&!moved){
      guide='攻略実演 · 風と逆方向にも歩ける。ガードで踏みとどまる'
      key('KeyL',true);action=13;moved=true
    }
    if(action>0&&--action===0){key('KeyD',false);key('KeyL',false)}
    const after=active&&(s.stage===0||kind==='fog'&&s.time>5.7)
    if(after&&!end){
      end=true;guide='効果終了 · タルンルソルクの隙に攻撃'
      if(kind==='fog'){b.clearWeather();status='濃霧 · 終了処理で霧を解除'}
      // A second beat with normal enemy AI and real attack controls. Move the
      // enemy to a test engagement distance to shorten the capture.
      b.m.set(b.p.x,0,b.p.z-3.2);arena.resolve(b.m,1.04);camera.reset(b);elapsedBefore=demoTime
    }
    if(end&&frames%6===0){key('KeyJ',true);key('KeyJ',false)}
    const advance=!warning&&!active?10:s.stage===2&&['frost','heat'].includes(kind)&&s.time-s.strikeAt>1.9?12:4
    tick(advance,false,true)
    if(kind==='red-moon'&&s.stage===2)camera.camera.rotateX(.14)
    paint();track.requestFrame()
    await new Promise(r=>setTimeout(r,24))
    if(end&&demoTime-elapsedBefore>2.0)break
  }
  audioActive=false;key('KeyD',false);key('KeyL',false)
  recorder.stop();await ended;track.stop()
  const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());let data=''
  for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return {base64:btoa(data),warning,active,end,hp:b.hp,bossHp:b.bossHp,stats:w.snapshot()}
}

await field('FIELD_001')
reset('thunder')
export const weatherDemo={get b(){return b}, get arena(){return arena}, get baseline(){return{baseFog,baseBackground,baseSun,baseSunColor}},
  scene,renderer, field, group, solo, attach, reset, tick, paint, warp,key, w:()=>w, seconds, record, kinds:weatherKinds, input,canvas,ctx,hud,hunter,monster,fx,sound,prepareAudio,
  get camera(){return camera},
  steerWorld(x:number,z:number){
    const c=Math.cos(camera.yaw),s=Math.sin(camera.yaw)
    joystick.value.x=-c*x+s*z
    joystick.value.y=-s*x-c*z
  },
  beginAudio(){audioActive=true;return destination!.stream.getAudioTracks()[0]},
  endAudio(){audioActive=false},
}
Object.assign(window,{weatherDemo})
