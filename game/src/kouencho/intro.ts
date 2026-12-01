import { Group, PerspectiveCamera, PointLight, Vector3 } from 'three'
import type { SoundCue } from '../battle-audio'
import type { IntroCues } from '../monster-intro'
import { ContactShadow } from '../contact'
import { HunterModel } from '../hunter'
import { clamp, mix, smooth, yawTo } from '../math'
import type { MonsterIntro } from '../monster-intro'
import type { MonsterModel } from '../monster-model'
import type { Arena } from '../world'
import { kouenchoVoices } from './config'
import { KouenchoVisuals } from './visuals'

const launch = 1.72
const scorch = 2.55
const reveal = 3.25
const roar = 5.02
const dive = 8.52
const strike = 9.74
const duration = 10.6
const cues = [
  [.52, kouenchoVoices.shot, .86],
  [launch, 'flame-shot', .78],
  [scorch, 'thorn-explode', .87],
  [reveal + .25, 'air-pressure', .46],
  [roar, kouenchoVoices.intro, 1],
  [dive, 'wing-dive', .94],
  [strike, 'earth-slam', .74],
] satisfies [number, SoundCue, number][]

const between = (t: number, from: number, to: number) => clamp((t-from)/(to-from),0,1)
const eased = (t: number, from: number, to: number) => smooth(between(t,from,to))

export class KouenchoIntro implements MonsterIntro {
  readonly camera = new PerspectiveCamera(39,1,.06,165)
  readonly root = new Group()
  private readonly traveler = new HunterModel(true)
  private readonly travelerShadow = new ContactShadow(.88,.68)
  private readonly birdShadow = new ContactShadow(1.85,.72)
  private readonly fireLight = new PointLight(0xff6b24,0,4,2)
  private readonly aim = new Vector3()
  private readonly source = new Vector3()
  private readonly ground = new Vector3()
  private readonly spark = new Vector3()
  private readonly bird = new Vector3()
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  private time = 0
  private nextCue = 0
  private called = false
  private flame?: KouenchoVisuals

  constructor() {
    this.root.add(this.traveler.root,this.travelerShadow.mesh,this.birdShadow.mesh,this.fireLight)
  }

  get openingVoiceStarted() { return this.called }

  reset() {
    this.time=0
    this.nextCue=0
    this.called=false
    this.flame?.clear()
    this.fireLight.intensity=0
  }

  advance(dt: number, arena: Arena, monster: MonsterModel, audio: IntroCues, overlay: HTMLElement) {
    if(!this.flame) {
      this.flame=new KouenchoVisuals(arena.height,arena.radius)
      this.root.add(this.flame.root)
    }
    const t=this.time=Math.min(duration,this.time+dt)
    this.poseTraveler(t,dt,arena)
    this.poseBird(t,dt,arena,monster)
    this.poseFire(t,arena,monster,this.flame)
    this.frameCamera(t)
    arena.updateCameraVisibility(dt,this.camera.position,this.aim)
    overlay.style.setProperty('--intro-title',String(eased(t,roar,roar+.3)*(1-eased(t,dive-.45,dive))))
    overlay.style.setProperty('--intro-dark',String(Math.max(1-eased(t,0,.43),eased(t,10.07,duration))))
    while(this.nextCue<cues.length && cues[this.nextCue][0]<=t) {
      const [,cue,gain]=cues[this.nextCue++]
      audio.play(cue,undefined,gain)
      if(cue===kouenchoVoices.intro) this.called=audio.isPlaying(cue)
    }
    return t>=duration && !audio.isPlaying(kouenchoVoices.intro)
  }

  private poseTraveler(t: number,dt: number,arena: Arena) {
    const root=this.traveler.root
    const startled=eased(t,2.28,2.88)
    const flee=between(t,8.84,10.56)
    const running=eased(t,8.84,9.07)
    const x=-2.25-startled*.44-flee*3.8
    const z=-12.65+startled*.30+flee*1.6
    const y=arena.height(x,z)
    root.position.set(x,y,z)
    const looking=eased(t,2.38,3.27)
    root.rotation.y=mix(.76,2.47,looking)+running*2.65
    const sip=t<2.50?Math.min(.66,.05+t*.57)+eased(t,2.03,2.50)*.34:0
    this.traveler.poseTraveler(dt,sip,looking*(1-running),running)
    this.travelerShadow.follow(this.ground.set(x,y,z),.61)
  }

  private poseBird(t: number,dt: number,arena: Arena,monster: MonsterModel) {
    const visible=t>=reveal
    const drop=between(t,dive,strike)
    const pass=between(t,strike,duration)
    const glide=eased(t,reveal,roar)
    const x=mix(2.2,-1.24,drop*drop)-pass*1.52
    const z=mix(-22,-11.7,drop*drop)+pass*4.4
    const y=arena.height(x,z)
    const lift=mix(5.60,4.35,glide)-drop*drop*3.99+pass*1.98+Math.sin(t*5.5)*.10*(1-drop)
    this.bird.set(x,y,z)
    monster.root.visible=visible
    monster.root.position.copy(this.bird)
    monster.root.rotation.y=yawTo(this.bird,this.aim.set(-2.0,0,-9.8))
    monster.setFlightOffset(lift)
    if(t<roar) monster.animate('walk',dt)
    else if(t<roar+1.07) monster.animate('enrage',dt,between(t,roar,roar+1.07))
    else if(t<dive) monster.animate('idle',dt)
    else monster.animate('rush',dt,mix(.35,1,between(t,dive,strike+.30)))
    monster.setEmberGlow(visible?.24+.36*eased(t,dive,strike):0)
    this.birdShadow.mesh.visible=visible
    this.birdShadow.follow(this.bird,mix(.16,.67,drop)*(1-pass*.54))
  }

  private poseFire(t: number,arena: Arena,monster: MonsterModel,fire: KouenchoVisuals) {
    fire.startFrame()
    const shot=fire.shots[0]
    const impactY=arena.height(-1.10,-11.35)
    this.ground.set(-1.10,impactY,-11.35)
    shot.active=t>=launch && t<scorch
    shot.age=t-launch
    this.source.set(2.2,6.8,-22)
    shot.position.copy(this.source).lerp(this.ground,between(t,launch,scorch))
    shot.show(yawTo(this.source,this.ground))
    if(shot.active) {
      this.spark.copy(shot.position).lerp(this.source,.13)
      fire.droplets(shot.position,this.spark,t,13,.19,.17)
    }
    const impact=t>=strike?strike:scorch
    const age=t-impact
    if(t>=strike) this.ground.set(-1.24,arena.height(-1.24,-11.7),-11.7)
    if(age>=0 && age<.88) {
      const size=1-eased(age,.11,.88)
      this.spark.copy(this.ground).y+=.28+age*1.05
      fire.droplets(this.ground,this.spark,t,28,.19+age*1.45,.32*size)
    }
    if(t>=reveal) {
      for(const emitter of ['FireWingL','FireWingR']) {
        const wing=monster.emitter(emitter,this.source)
        this.spark.copy(wing).add(this.aim.set(.07,.22,-.45))
        fire.droplets(wing,this.spark,t,8,.18,.13+.07*eased(t,dive,strike))
      }
    }
    this.fireLight.position.copy(shot.active?shot.position:this.ground)
    this.fireLight.position.y+=.35
    this.fireLight.intensity=shot.active?7:age>=0?10*(1-eased(age,0,.72)):0
    fire.endFrame()
  }

  private frameCamera(t: number) {
    const {camera,aim}=this
    const {x,y,z}=this.traveler.root.position
    const rumble=this.reducedMotion?0:
      Math.sin((t-scorch)*52)*.08* (1-eased(t,scorch,scorch+.4)) * Number(t>=scorch)
    if(t<reveal) {
      const react=eased(t,2.48,reveal)
      camera.fov=39
      camera.position.set(mix(-.12,-.72,t/reveal)+rumble,y+1.16+react*.24,-9.29)
      aim.set(x+.39+react*.53,y+1.31+react*1.2,z-.35-react*1.4)
    } else if(t<4.58) {
      const tilt=eased(t,reveal,4.58)
      camera.fov=45
      camera.position.set(-5.05+tilt*.65,y+1.62+tilt*.69,-10.80-tilt*.89)
      aim.set(.60,mix(4.03,5.42,tilt),-21.7)
    } else if(t<dive) {
      const push=eased(t,4.58,dive)
      camera.fov=40
      camera.position.set(-.38+push*.53,3.26+push*.37,-15.9-push*.73)
      aim.set(.76+push*.16,5.26,-21.8)
    } else {
      const push=eased(t,dive,strike)
      const shake=this.reducedMotion?0:Math.sin((t-strike)*51)*.10*(1-eased(t,strike,strike+.42))*Number(t>=strike)
      camera.fov=49
      camera.position.set(-6.67+shake,y+2.36+shake,-6.75-push*.55)
      aim.set(mix(.02,-2.21,push),mix(4.15,1.40,push),mix(-20,-11.33,push))
    }
    camera.updateProjectionMatrix()
    camera.lookAt(aim)
  }
}
