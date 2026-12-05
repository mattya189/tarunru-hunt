// Render harness for the Raven premiere. The game serves the encoded, voiced MP4.
import {
  ACESFilmicToneMapping, AdditiveBlending, CanvasTexture, CylinderGeometry, DoubleSide,
  Group, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera,
  PointLight, RingGeometry, Scene, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three'
import { fieldFor } from '../src/fields'
import { MonsterModel } from '../src/monster-model'
import { Arena } from '../src/world'
import { raven } from '../src/raven/config'
import { RavenVisuals } from '../src/raven/visuals'
import { kouencho } from '../src/kouencho/config'
import { KouenchoVisuals } from '../src/kouencho/visuals'
import { clamp,yawTo } from '../src/math'

const duration=25.16
const scene=new Scene()
const field=new Arena(fieldFor(raven.fieldId))
const [r,b]=await Promise.all([MonsterModel.load(raven),MonsterModel.load(kouencho),field.prepare()])
field.activate(scene)
field.sun.shadow.mapSize.set(1024,1024)
b.groundHeight=r.groundHeight=field.height
const camera=new PerspectiveCamera(43,innerWidth/innerHeight,.08,155)
const renderer=new WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'})
renderer.setSize(innerWidth,innerHeight)
renderer.toneMapping=ACESFilmicToneMapping
renderer.toneMappingExposure=1.08
renderer.outputColorSpace=SRGBColorSpace
renderer.shadowMap.enabled=true
renderer.shadowMap.type=PCFShadowMap
document.body.prepend(renderer.domElement)
const ravenFX=new RavenVisuals(field.height)
const fire=new KouenchoVisuals(field.height,field.radius)
const effects=new Group()
scene.add(r.root,b.root,ravenFX.root,fire.root,effects)
const purple=new PointLight(0xff367f,0,12,2), amber=new PointLight(0xff5d29,0,8,2), fill=new PointLight(0x8dbafa,10,12,2)
scene.add(purple,amber,fill)

function radial() {
  const c=document.createElement('canvas'); c.width=c.height=96
  const g=c.getContext('2d')!, fade=g.createRadialGradient(48,48,1,48,48,46)
  fade.addColorStop(0,'rgba(255,255,255,1)')
  fade.addColorStop(.14,'rgba(255,255,255,.82)')
  fade.addColorStop(.34,'rgba(255,255,255,.31)')
  fade.addColorStop(.65,'rgba(255,255,255,.075)')
  fade.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=fade;g.fillRect(0,0,96,96)
  return new CanvasTexture(c)
}
const halo=radial()
const glow=(color:number)=>{
  const s=new Sprite(new SpriteMaterial({map:halo,color,blending:AdditiveBlending,depthWrite:false,toneMapped:false,opacity:.9}))
  effects.add(s)
  return s
}
const eyes=ravenFX.eyes.map(()=>glow(0xff2e9c))
const flashes=Array.from({length:4},()=>glow(0xff709e))
const particles=Array.from({length:71},(_,i)=>glow(i<36?0xe4894f:0xfd40ae))
const shock=new Mesh(new RingGeometry(.86,1,96).rotateX(-Math.PI/2),new MeshBasicMaterial({
  color:0xff89c2,side:DoubleSide,transparent:true,blending:AdditiveBlending,depthWrite:false,toneMapped:false,
}))
effects.add(shock)
const axis=new Vector3(0,1,0), diff=new Vector3()
const beamGeo=new CylinderGeometry(1,1,1,10)
function makeBeam() {
  return [0xff608f,0xf71a89,0xffe7fb].map(color=>{
    const m=new Mesh(beamGeo,new MeshBasicMaterial({color,transparent:true,blending:AdditiveBlending,depthWrite:false,toneMapped:false}))
    effects.add(m)
    return m
  })
}
const beams=Array.from({length:8},makeBeam)
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const n=(t:number,a:number,b:number)=>clamp((t-a)/(b-a),0,1)
const s=(t:number,a:number,b:number)=>{const p=n(t,a,b);return p*p*(3-2*p)}
const lerp=(a:number,b:number,p:number)=>a+(b-a)*p
const center=v(), birdAim=v(), bird=v(), ray=v(), aim=v(), tmp=v(), target=v(), lineStart=v()
const launch=v(), from=v(), to=v()
const landing=v(1.65,0,-2.25), birdDown=v(7.5,0,-5.6)
const release=[4.72,5.13,5.51]
const eyeFire=[14.96,15.44,15.85,16.21,16.56,16.76,17.08,17.08]
const impact=17.08

function birdPath(t:number,out:Vector3) {
  if(t<8.9) {
    const flick=s(t,4.93,5.27)-s(t,5.40,5.96), bank=s(t,7.38,7.68)-s(t,7.72,8.22)
    out.set(lerp(-9.7,7.1,s(t,-.5,8.9))+flick*.7,5.8+Math.sin(t*.75)*.68-flick*.65-bank*.95,-12.25+Math.sin(t*.65)*1.45+bank*1.1)
  } else if(t<10.72) {
    const p=s(t,8.9,10.72)
    out.set(lerp(7.1,8.7,p),lerp(6.1,9.0,p),lerp(-12.9,-14.4,p))
  } else if(t<12.22) {
    const p=n(t,10.72,12.22)**1.36
    out.set(lerp(8.7,landing.x,p),lerp(9.0,.61,p),lerp(-14.4,landing.z,p))
  } else if(t<14.96) {
    const p=n(t,12.22,14.96)
    out.set(lerp(landing.x,6.9,p)-Math.sin(p*Math.PI)*1.3,lerp(.61,4.65,s(t,12.24,14.45)),-2.25-5.9*p)
  } else if(t<impact) {
    const p=n(t,14.96,impact)
    out.set(6.9+p*2.7,4.65-p*.95+Math.sin((t-14.96)*20)*.11,-8.15+.93*p)
  } else {
    const p=n(t,impact,18.03)
    out.set(lerp(9.6,birdDown.x,p),lerp(3.7,0,p*p),lerp(-7.22,birdDown.z,p))
  }
  return out
}
function pose(t:number,dt:number) {
  const shift=s(t,11.24,11.89), stumble=Math.sin(shift*Math.PI)
  const rage=n(t,20.94,24.55), tremor=s(t,21.35,21.65)*(1-s(t,24.35,24.95))
  const x=lerp(-.2,-3.15,shift)+.11*Math.sin(t*24)*tremor
  const z=lerp(-1.8,-.1,shift)
  center.set(x,field.height(x,z),z)
  birdPath(t,bird)
  r.root.position.copy(center)
  if(t>=20.94) r.root.rotation.set(.095*Math.sin(t*18)*tremor,lerp(1.56,1.15,s(t,20.94,21.71))+.17*Math.sin(t*20)*tremor,.13*Math.sin(t*24+.4)*tremor,'YXZ')
  else r.root.rotation.set(0,yawTo(center,bird),-.35*stumble,'YXZ')
  r.setFlightOffset(.49*stumble)
  if(t<1.78) r.animate('idle',dt)
  else if(t<4.46) r.animate('enrage',dt,n(t,1.78,4.46))
  else if(t<5.89) r.animate('ravenFeathers',dt,n(t,4.46,5.89))
  else if(t<8.86) r.animate('ravenLaser',dt,.03+.96*n(t,5.89,8.86))
  else if(t<11.22) r.animate('idle',dt)
  else if(t<12.05) r.animate('rush',dt,.13+.79*n(t,11.22,12.05))
  else if(t<12.52) r.animate('idle',dt)
  else if(t<18.29) r.animate('special',dt,n(t,12.52,18.29))
  else if(t<20.94) r.animate('idle',dt)
  else r.animate('enrage',dt,clamp(rage+.095*Math.sin(t*17)*tremor,0,1))
  r.setEyeGlow(.09+.55*(s(t,5.88,7.35)*(1-s(t,8.46,8.9))+s(t,12.54,14.5)*(1-s(t,17.52,19.12)))+.52*tremor,t>=20.94)

  b.root.position.set(bird.x,field.height(bird.x,bird.z),bird.z)
  b.setFlightOffset(bird.y)
  birdPath(t+.06,birdAim)
  const face=t>=impact?1.0:t>=10.72 && t<12.23?yawTo(bird,landing):yawTo(bird,birdAim)
  const pitch=t<impact?.32*s(t,10.69,11.28)*(1-s(t,11.85,12.38)):-.34*Math.sin(Math.PI*n(t,impact,18.03))
  const bank=.47*(s(t,7.32,7.70)-s(t,7.73,8.48))-.23*(s(t,8.9,9.67)-s(t,10.24,10.72))
  b.root.rotation.set(pitch+.24*s(t,18.02,18.67),face,bank-.66*s(t,17.81,18.54),'YXZ')
  if(t>=impact) b.animate('defeat',dt,n(t,impact,19.1))
  else if(t>=10.22 && t<12.48) b.animate('rush',dt,n(t,10.22,12.48))
  else if(t>=15.78 && t<16.04) b.animate('hit',dt,n(t,15.78,16.04))
  else b.animate('walk',dt)
  b.setEmberGlow((.25+.56*s(t,9.21,11.25))*(1-s(t,impact,18.31)))
}
function beam(i:number,a:Vector3,b:Vector3,size:number,strength:number) {
  diff.copy(b).sub(a)
  const length=diff.length()
  if(length<.02)return
  const parts=beams[i]
  parts.forEach((m,j)=>{
    const radius=size*[.45,.25,.082][j]
    m.visible=true
    m.position.copy(a).addScaledVector(diff,.5)
    m.quaternion.setFromUnitVectors(axis,diff.normalize())
    // Reset the shared direction for the next layer.
    diff.copy(b).sub(a)
    m.scale.set(radius,length,radius)
    m.material.opacity=strength*[.18,.37,.95][j]
  })
}
function paint(t:number) {
  for(const set of beams)for(const obj of set)obj.visible=false
  for(const obj of [...eyes,...flashes,...particles])obj.visible=false
  for(const {mesh} of ravenFX.feathers)mesh.visible=false
  fire.startFrame()
  if(t<18.6)for(const name of ['FireWingL','FireWingR']) {
    const wing=b.emitter(name,from)
    to.copy(wing).add(tmp.set(-.30,.15,-.46))
    fire.droplets(wing,to,t,t>10.55&&t<12.36?19:11,.20,.22*(1-s(t,17.10,18.6)))
  }
  fire.endFrame()
  release.forEach((start,i)=>{
    const p=n(t,start,start+.51+i*.07)
    if(t<start || p>=1)return
    r.emitter(i%2?'MuzzleR':'MuzzleL',launch)
    birdPath(start+.51+i*.07,target)
    target.y+=1.05
    const {mesh}=ravenFX.feathers[i]
    mesh.visible=true;mesh.position.copy(launch).lerp(target,p)
    mesh.lookAt(target)
    const a=from.copy(launch).lerp(target,Math.max(0,p-.19))
    beam(i,a,mesh.position,.28,.94)
  })
  ravenFX.syncFeathers()
  const beamPower=s(t,7.29,7.41)*(1-s(t,8.37,8.66))
  if(t>=5.98 && t<8.75){
    for(let i=0;i<2;i++){
      r.emitter(i?'MuzzleR':'MuzzleL',from)
      const f=flashes[i]
      f.visible=true; f.position.copy(from)
      f.scale.setScalar(.28+s(t,6.04,7.27)*.71+.90*beamPower)
      if(beamPower>0){
        to.copy(bird).add(tmp.set((i-.5)*1.4,.8+s(t,7.65,8.27)*1.6,-1.4))
        beam(i,from,to,.32+Math.sin(t*50)*.05,beamPower)
      }
    }
  }
  for(let i=0;i<8;i++){
    const eye=ravenFX.eyes[i],g=eyes[i],create=12.68+i*.115
    const spread=s(t,create,create+.58),gone=s(t,17.49+i*.034,18.3+i*.04)
    eye.visible=t>=create && gone<1
    if(!eye.visible)continue
    const a=i*Math.PI/4 + .53 + .23*(t-13.4)
    const orbit=lerp(.65,3.5+(i%3)*.44,spread)*(1+gone*.45)
    eye.position.copy(center).add(tmp.set(Math.sin(a)*orbit,lerp(.62,1.4+(i%3)*.92,spread)-gone*.65,Math.cos(a)*orbit))
    eye.lookAt(bird)
    eye.scale.setScalar(spread*(1-gone)*(.85+Math.sin(t*8+i)*.08))
    g.visible=true;g.position.copy(eye.position).y+=.40
    const firing=s(t,eyeFire[i],eyeFire[i]+.043)*(1-s(t,eyeFire[i]+.13,eyeFire[i]+.28))
    g.scale.setScalar((1.11+.3*spread+.69*firing)*(1-gone))
    g.material.opacity=.7*(1-gone)
    if(firing>0) {
      lineStart.copy(g.position)
      ray.copy(bird).add(tmp.set(.16*(i%2?1:-1),.67,0))
      beam(i,lineStart,ray,.23+.11*firing,firing)
    }
  }
  ravenFX.syncEyes()
  if(t>=20.94)ravenFX.rage(center,r.root.rotation.y,t*1.62)
  const shockP=n(t,impact,impact+.86)
  shock.visible=t>=impact && shockP<1
  shock.position.set(8.8,field.height(8.8,-7)+.045,-7)
  shock.scale.set(.7+shockP*9,1,.7+shockP*9)
  shock.material.opacity=(1-shockP)*.77
  const groundHit=12.22, crash=18.02
  for(let i=0;i<particles.length;i++){
    const obj=particles[i],fireDust=i<36
    const event=fireDust?(t>crash?crash:groundHit):impact
    const life=.72+(i%9)*.098
    const p=n(t,event,event+life)
    if(t<event || p>=1)continue
    const base=fireDust?(t>crash?birdDown:landing):target.set(9.55,3.7,-7.22)
    const a=i*2.399, radius=(.8+(i%11)*.27)*p
    obj.position.copy(base).add(tmp.set(Math.sin(a)*radius,.22+Math.sin(Math.PI*p)*(.40+i%5*.26),Math.cos(a)*radius))
    obj.visible=true;obj.scale.setScalar((fireDust?.35:.38)*(1-p)+.13)
    obj.material.opacity=(1-p)*.86
  }
  purple.position.copy(center).y+=2.65
  purple.intensity=15+34*beamPower+35*s(t,12.68,14.8)*(1-s(t,17.35,18.3))+28*s(t,20.9,21.29)*(1-s(t,24.46,25.12))
  amber.position.copy(bird).y+=1.1
  amber.intensity=14*(1-s(t,17.09,18.55))+32*Math.max(1-n(t,12.22,12.75),0)*Number(t>=12.22)
  fill.position.copy(center).add(tmp.set(2,3,5))
}
function cameraAt(t:number) {
  if(t<1.77) {
    camera.fov=46
    camera.position.set(2.9-1.08*t,2.43+t*.38,7.25+t*.56)
    aim.set(-3.75+.98*t,3.35+t*.26,-10.5)
  } else if(t<4.65) {
    camera.fov=45
    camera.position.set(5.48-(t-1.77)*.61,1.13+(t-1.77)*.23,2.9-(t-1.77)*.58)
    aim.copy(center).add(tmp.set(.05,1.95,-.12))
  } else if(t<7.32) {
    camera.fov=54
    camera.position.set(-7.45+.41*(t-4.65),2.9,4.8-.24*(t-4.65))
    aim.copy(center).lerp(bird,.42).y=2.82
  } else if(t<8.94) {
    camera.fov=48
    camera.position.set(-4.3-(t-7.32)*.73,3.61,-2.4)
    aim.copy(center).lerp(bird,.46).y+=.96
  } else if(t<10.70) {
    camera.fov=43
    camera.position.set(0.1+.9*(t-8.94),4.69+.28*(t-8.94),-2.77)
    aim.copy(bird).y+=.5
  } else if(t<12.70) {
    camera.fov=53
    camera.position.set(6.65,2.45,5.1+.69*n(t,10.7,12.70))
    const shake=t>=12.22?.10*Math.sin((t-12.22)*47)*(1-n(t,12.22,12.63)):0
    camera.position.x+=shake; camera.position.y+=shake*.6
    aim.set(1.4-3.18*s(t,11.57,12.38),2.57-1.09*s(t,11.48,12.39),-2.9)
  } else if(t<14.67) {
    const p=s(t,12.7,14.67)
    camera.fov=lerp(47,55,p)
    camera.position.set(2.3+1.4*p,1.55+1.78*p,5.8+1.32*p)
    aim.copy(center).add(tmp.set(.3,1.65+.68*p,-.12))
  } else if(t<17.48) {
    const p=n(t,14.67,17.48)
    camera.fov=52
    camera.position.set(-1.0+p*3.15,6.63-p*.75,9.4-p*1.1)
    aim.copy(center).lerp(bird,.46+.17*p).y+=.47
  } else if(t<20.84) {
    const p=n(t,17.48,20.84)
    camera.fov=42
    camera.position.set(12.7-p*1.84,3.65-p*.56,-1.71-p*.65)
    aim.copy(birdDown).y+=1.04+(1-s(t,17.48,18.22))*.68
  } else {
    const p=s(t,20.84,24.55), a=lerp(.94,1.28,p)
    camera.fov=lerp(46,46,p)
    const d=lerp(6.77,5.35,p)
    camera.position.set(center.x+Math.sin(a)*d,1.09+.59*p,center.z+Math.cos(a)*d)
    aim.copy(center).add(tmp.set(.13,1.95+p*.16,0))
  }
  camera.updateProjectionMatrix()
  camera.lookAt(aim)
}
const el=(id:string)=>document.getElementById(id)!
function frame(t:number) {
  t=clamp(t,0,duration)
  pose(t,.04);paint(t);cameraAt(t)
  el('title').style.opacity=String(s(t,21.24,21.90)*(1-s(t,24.2,24.87)))
  el('fade').style.opacity=String(1-s(t,0,.48)+s(t,24.53,25.1))
  el('flash').style.opacity=String(.50*s(t,17.05,17.10)*(1-s(t,17.10,17.27))+.11*s(t,7.29,7.34)*(1-s(t,7.34,7.49)))
  renderer.render(scene,camera)
}
Object.assign(window,{ravenPremiere:{frame,duration}})
frame(0)
