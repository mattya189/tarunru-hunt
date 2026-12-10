import { weatherDemo as demo } from './weather-preview'
import { terrain, terrainId, type TerrainKind } from '../src/investigation/terrain/definitions'
import { attachTerrain, type TerrainRuntime } from '../src/investigation/terrain/runtime'
import { notifyInvestigation } from '../src/investigation/ui/presentation'
import '../src/investigation/terrain/stage5'

let runtime:TerrainRuntime, kind:TerrainKind, text='', guide='', elapsed=0, deadline=100
const {canvas,ctx,key,warp}=demo
const state=()=>runtime.snapshot()
const wait=(seconds:number,quiet=false,visual=false)=>{
  demo.tick(Math.round(seconds*60),quiet,visual)
  elapsed+=Math.round(seconds*60)/60
}
const reset=(k:TerrainKind,level=1000,limit=100,seed='stage8b-capture')=>{
  demo.b.clearWeather();demo.reset('thunder')
  demo.b.clearWeather();kind=k;text='';guide='';elapsed=0;deadline=limit
  demo.hud.stop()
  demo.hud.start({anomalies:[{id:terrainId(k),revision:1,kind:'fieldCommon',targetIndex:null}]} as never)
  runtime=attachTerrain({kind:k,level,strength:1,limit,seed,battle:demo.b,arena:demo.arena,scene:demo.scene,
    notify:message=>{text=message;notifyInvestigation({kind:'field',text:message})},
    sound:(cue)=>demo.sound(cue,.48)})
  runtime.quality(true)
  demo.b.hp=demo.b.weapon.hp
  demo.camera.camera.fov=57;demo.camera.camera.updateProjectionMatrix()
}
function paint(){
  const renderer=demo.renderer
  renderer.render(demo.scene,demo.camera.camera)
  ctx.drawImage(renderer.domElement,0,0)
  ctx.fillStyle='#100e1be9';ctx.fillRect(0,0,844,69);ctx.fillRect(0,345,844,45)
  ctx.fillStyle='#dfd1fa';ctx.font='bold 14px system-ui';ctx.fillText('怪物異変調査 · 第8段階B / '+demo.arena.data.name,14,22)
  ctx.font='bold 22px system-ui';ctx.fillStyle='#fff'
  ctx.fillText(terrain[kind].symbol+'  '+terrain[kind].name,14,52)
  ctx.font='bold 16px system-ui';ctx.fillStyle='#ffe1a9';ctx.fillText(text,186,51,440)
  ctx.fillStyle='#352f41';ctx.fillRect(651,18,171,8);ctx.fillStyle='#7de1a3';ctx.fillRect(651,18,demo.b.hp/demo.b.weapon.hp*171,8)
  ctx.font='14px system-ui';ctx.fillStyle='#ded8f2'
  ctx.fillText('HP '+Math.ceil(demo.b.hp)+'    '+elapsed.toFixed(1)+' s',651,52)
  ctx.font='17px system-ui';ctx.fillStyle='#fff'
  ctx.fillText(guide||terrain[kind].hint,15,373,811)
}
function moveNear(x:number,z:number){
  warp(x,z)
  demo.camera.reset(demo.b)
}
function face(x:number,z:number){
  const yaw=Math.atan2(x-demo.b.p.x,z-demo.b.p.z)
  Object.assign(demo.b,{playerYaw:yaw})
  demo.camera.reset(demo.b)
}
async function record(){
  await demo.prepareAudio()
  paint()
  const stream=canvas.captureStream(24),track=stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack
  const audioTrack=demo.beginAudio().clone()
  stream.addTrack(audioTrack)
  const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:1550000})
  const chunks:Blob[]=[]
  const ended=new Promise<void>(resolve=>{recorder.onstop=()=>resolve()})
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
  const milestones=new Set<string>()
  let setPosition=false,action=0,stage=-1,bossDemo=0,showEndAt=Infinity,shelterBy=Infinity
  const shrinkMode=kind==='shrink'
  recorder.start(500)
  paint();track.requestFrame()
  await new Promise(resolve=>setTimeout(resolve,100))
  for(let i=0;i<(shrinkMode?920:450);i++){
    const s=state(), z=s.zones[0]
    if(!shrinkMode&&s.stage==='warning'&&z&&!setPosition){
      setPosition=true
      if(kind==='fracture'||kind==='wave'){
        const line=z.lines[0]
        moveNear(line?(line.ax+line.bx)/2:z.x,line?(line.az+line.bz)/2:z.z)
        face(z.x,z.z-4)
      }else{
        const distance=kind==='crystal'?z.radius+1.55:z.radius*.22
        moveNear(z.x,z.z+distance);face(z.x,z.z)
      }
      guide=terrain[kind].hint
    }
    if(s.stage==='warning'||s.boundary?.step)milestones.add('warning')
    if(s.stage==='active'||s.boundary?.step)milestones.add('active')
    if(s.stage==='warning'&&s.at-s.time<.18&&kind==='fracture'&&action===0){
      key('KeyD',true);key('Space',true);key('Space',false);action=9
      guide='回避 · 爆発方向と直角に亀裂を横切る'
    }
    if(s.stage==='warning'&&s.at-s.time<.42&&kind==='wave'&&action===0){
      key('KeyL',true);action=30;guide='ガード · 予告の矢印に対して構える'
    }
    if(s.stage==='active'&&kind==='sink'&&action===0&&s.time-s.at>1.3){
      key('KeyD',true);key('Space',true);key('Space',false);action=15;guide='脱出 · 歩きが遅くなる陥没を回避で離れる'
    }
    if(s.stage==='active'&&kind==='gravity'&&!action&&s.time-s.at>.3){
      key('KeyD',true);action=18;guide='移動 · 輪の内外で歩き速度が変わる'
    }
    if(s.stage==='active'&&kind==='crystal'&&z&&z.hp>0&&i%10===0){
      face(z.x,z.z);key('KeyJ',true);key('KeyJ',false)
      guide='攻撃 · 大剣で結晶を割る'
    }
    if(s.stage==='active'&&kind==='crystal'&&z&&z.hp<=0&&bossDemo===0&&s.zones[1]?.hp>0){
      const b=s.zones[1]
      moveNear(b.x,b.z+2.9)
      demo.b.m.set(b.x,0,b.z-2.8);demo.arena.resolve(demo.b.m,1.04)
      const rush=demo.b.monster.data.attacks.rush!
      const battle=demo.b as unknown as {beginAttack(a:typeof rush):void;bossYaw:number}
      battle.bossYaw=0;battle.beginAttack(rush);bossDemo=1
      guide='遮断 · 結晶を挟んでタルンルソルクの突進を受ける'
    }
    if(bossDemo===1&&s.zones[1]?.hp===0){
      milestones.add('rush');bossDemo=2;showEndAt=elapsed+3;guide='破壊爆発 · 突進を止め、近くの敵に60ダメージ'
    }
    if(shrinkMode&&s.boundary&&s.boundary.step!==stage){
      stage=s.boundary.step
      guide=stage?'安全域 '+stage+' / 3 · 点線の内側へ移動':'最初はフィールド全域が安全'
      if(stage>0){moveNear(0,-s.boundary.radius+1.35);shelterBy=s.time+4}
      if(stage===3)showEndAt=s.time+4
      milestones.add('shrink'+stage)
    }
    if(shrinkMode&&Number.isFinite(shelterBy)){
      const position=demo.b.p, distance=Math.hypot(position.x,position.z)
      if(distance<8||s.time>=shelterBy){
        demo.steerWorld(0,0)
        if(distance>s.boundary!.radius-.5)moveNear(0,-8)
        shelterBy=Infinity
      }else demo.steerWorld(-position.x/distance,-position.z/distance)
    }
    if(kind==='crystal'&&elapsed>showEndAt){
      demo.b.clearWeather()
      milestones.add('end');guide='戦闘終了 · 結晶と遮断判定を解除';text='終了処理済み'
    }
    if(action>0&&--action===0){key('KeyD',false);key('KeyS',false);key('KeyL',false)}
    if(s.stage==='restore'){milestones.add('end');if(bossDemo!==2)guide='効果終了 · 地形の判定が解除された'}
    if(shrinkMode&&s.time>showEndAt){demo.b.clearWeather();milestones.add('end');guide='戦闘終了 · 境界を解除';text='終了処理済み'}
    const fast=shrinkMode?(s.time%(deadline/4)>4&&s.time%(deadline/4)<deadline/4-5?16:7):
      s.stage==='idle'||s.stage==='active'&&['sink','gravity','crystal'].includes(kind)&&s.time-s.at>4?8:3
    wait(fast/60,true,true)
    paint();track.requestFrame()
    await new Promise(resolve=>setTimeout(resolve,25))
    if(milestones.has('end')&&(shrinkMode||s.stage==='idle'||kind==='crystal')){await new Promise(resolve=>setTimeout(resolve,240));break}
  }
  for(const k of ['KeyD','KeyS','KeyL'])key(k,false)
  demo.steerWorld(0,0)
  demo.endAudio();recorder.stop();await ended;track.stop();audioTrack.stop()
  const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());let base64=''
  for(let i=0;i<bytes.length;i+=8192)base64+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return {base64:btoa(base64),milestones:[...milestones],hp:demo.b.hp,time:state().time,outcome:demo.b.outcome}
}
reset('fracture')
Object.assign(window,{terrainDemo:{demo,reset,state,paint,wait,moveNear,face,record,get runtime(){return runtime}}})
