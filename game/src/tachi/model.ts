import { loadGameModel } from '../battle-assets'
import { TwoHandGrip } from './grip'
import { attackClips, blendTimes } from './choreography'
import { createPotionBottle } from '../potion'
import { RoseAura } from './aura'
import { AnimationMixer, AnimationAction, Group, Object3D, Quaternion, Vector3, Mesh, MeshStandardMaterial, LoopOnce, InstancedMesh, MeshBasicMaterial, DoubleSide, Shape, ShapeGeometry } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const loops=new Set(['Idle','BattleIdle','Select','Walk','Run','Back','StrafeL','StrafeR','Guard'])
const axis=new Vector3(0,0,1)
export class TachiModel {
  readonly root=new Group()
  private mixer:AnimationMixer
  private clips=new Map<string,AnimationAction>()
  private active?:AnimationAction
  private current=''
  private grip:Object3D
  private hands:TwoHandGrip
  private sword:Object3D
  private saya:Object3D
  private bladeMaterial?:MeshStandardMaterial
  private scratch=new Object3D()
  private aim=new Vector3()
  private q=new Quaternion()
  private bladeQ=new Quaternion()
  private bottle=createPotionBottle()
  private aura:RoseAura
  private clock=0
  private petals:InstancedMesh
  private burst=0
  constructor(file:Awaited<ReturnType<GLTFLoader['loadAsync']>>) {
    this.root.add(file.scene);file.scene.scale.setScalar(1.27)
    this.mixer=new AnimationMixer(file.scene)
    for(const clip of [...file.animations,...attackClips()]){
      const a=this.mixer.clipAction(clip)
      if(!loops.has(clip.name)){a.setLoop(LoopOnce,1);a.clampWhenFinished=true}
      this.clips.set(clip.name,a)
    }
    this.grip=file.scene.getObjectByName('Grip')!;this.sword=file.scene.getObjectByName('Kogetsu')!;this.saya=file.scene.getObjectByName('SayaSocket')!
    file.scene.traverse(o=>{
      if(o instanceof Mesh){o.frustumCulled=false
        for(const m of Array.isArray(o.material)?o.material:[o.material])if(m.name.includes('cutting_edge')||m.name.includes('cutting edge'))this.bladeMaterial=m
      }
    })
    file.scene.getObjectByName('HandL')!.add(this.bottle)
    this.bottle.position.set(0,-.036,.028);this.bottle.scale.setScalar(.74)
    this.hands=new TwoHandGrip(file.scene,this.sword)
    this.aura=new RoseAura(this.root,this.sword)
    const petal=new Shape();petal.moveTo(0,-.06);petal.quadraticCurveTo(-.065,-.016,-.040,.032);petal.quadraticCurveTo(-.018,.065,0,.041);petal.quadraticCurveTo(.055,.083,.043,.018);petal.quadraticCurveTo(.032,-.03,0,-.06)
    this.petals=new InstancedMesh(new ShapeGeometry(petal,4),new MeshBasicMaterial({color:0xb62154,side:DoubleSide}),26)
    this.petals.frustumCulled=false;this.root.add(this.petals);this.petals.count=0
  }
  static async load(){return new TachiModel(await loadGameModel('models/tachi/kogetsu.glb'))}
  petalsBurst(){this.burst=.52}
  sheath(stowed:boolean){
    const parent=stowed?this.saya:this.grip
    if(this.sword.parent!==parent){parent.add(this.sword);this.sword.position.set(0,0,stowed?-.12:0);this.sword.quaternion.identity()}
  }
  pose(name:string,dt:number,ki:number,quality:number,time?:number){
    this.bottle.visible=name==='Drink'
    if(name==='Sheathe')this.sheath((time??0)>.53)
    else if(name==='Draw')this.sheath((time??0)<.22)
    else this.sheath(name==='Idle'||name==='Select')
    const next=this.clips.get(name)
    if(next && next!==this.active || next && time!==undefined && this.current===name && time+.045<next.time){
      const prev=this.active
      next.reset().setEffectiveWeight(1).play()
      if(prev && prev!==next)next.crossFadeFrom(prev,blendTimes[name]??.065,false)
      this.current=name;this.active=next
    }
    if(next && time!==undefined){next.paused=true;next.time=Math.min(time,next.getClip().duration-.00001)}
    else if(next)next.paused=false
    this.sword.quaternion.identity()
    this.mixer.update(dt)
    if(blendTimes[name]){this.hands.guideRight();this.hands.guideLeft()}
    const phase=time??0
    const gathering=quality>10 && name==='CounterMoon' && phase>=.40 && phase<.53
    if(this.bladeMaterial){
      const glow=ki>=100?2.5:ki>=60?1.55:ki>=30?.88:.4
      this.bladeMaterial.emissiveIntensity=glow+(gathering?1.4*Math.sin(Math.PI*(phase-.4)/.13):0)
    }
    this.aura.tick(dt,ki,quality,name==='DrawCut'||name==='Riposte'||name==='Moon'||name==='Leap'||name==='Retreat'||name==='CounterMoon')
    this.clock+=dt;this.burst=Math.max(0,this.burst-dt)
    const full=ki>=100, burst=this.burst>0
    const count=gathering?14:burst?24:full?19:ki>=60?9:ki>=30?3:0
    this.petals.count=Math.min(count,quality<=10?8:quality<=14?15:26)
    for(let i=0;i<this.petals.count;i++){
      const age=(this.clock*(burst?1.7:.62)+i*.618)%1,a=i*2.4+age*3.8
      const r=burst?.35+age*1.4:full?.54+.16*Math.sin(a):.30
      this.scratch.position.set(r*Math.sin(a)+(full||burst?0:-.34),.5+age*(full||burst?1.95:1.13),r*Math.cos(a)+.05+(burst&&name==='Retreat'?-age*1.3:0))
      if(gathering){
        const radius=(1-(phase-.4)/.13)*.8+.11
        this.scratch.position.set(Math.cos(a)*radius,1.48+Math.sin(a*2)*radius*.32,.34+Math.sin(a)*radius)
      }else if(quality>10 && name==='Whirl' && burst){
        const radius=.5+1.52*age
        this.scratch.position.set(radius*Math.sin(a+phase*7),1.1+.24*Math.sin(a*2),radius*Math.cos(a+phase*7))
      }
      this.scratch.rotation.set(a*2,a+age*4,i+age*5)
      this.scratch.scale.setScalar((.65+.35*Math.sin(Math.PI*age))*(ki<60&&!burst?.35:1))
      this.scratch.updateMatrix();this.petals.setMatrixAt(i,this.scratch.matrix)
    }
    this.petals.instanceMatrix.needsUpdate=true
  }
  directBlade(tip:Vector3,heel:Vector3){
    this.grip.getWorldPosition(heel)
    this.aim.subVectors(tip,heel).normalize()
    this.bladeQ.setFromUnitVectors(axis,this.aim)
    this.grip.getWorldQuaternion(this.q).invert()
    this.sword.quaternion.copy(this.q.multiply(this.bladeQ))
    if(blendTimes[this.current])this.hands.guideLeft()
  }
}
