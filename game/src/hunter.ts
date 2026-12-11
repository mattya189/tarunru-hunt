import { SwordAnimation } from './greatsword/poses'
import type { SwordPose } from './greatsword/combat'
import { Quaternion } from 'three'
import { ReaperPose } from './reaper/pose'
import type { Branch } from './reaper/combat'
import { TachiModel } from './tachi/model'
import { NaganotamaModel } from './naganotama/visuals'
import { SniperModel, type RifleMotion } from './sniper/model'
import { MimicModel } from './mimic/model'
import { TrickMotion } from './prankster/motion'
import { PranksterModel } from './prankster/model'
import { BoxGeometry, CylinderGeometry, DodecahedronGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Shape, Vector3 } from 'three'
import { HunterCostume } from './hunter-costume'
import type { HunterSkin } from './hunter-skins'
import { scytheHeel, scytheTip, type ReaperModel } from './reaper/model'
import { clamp, mix, smooth } from './math'
import { createPotionBottle, healingPotion, posePotion, potionSip } from './potion'

export type HunterPose = 'idle' | 'run' | 'dodge' | 'charge' | 'swing' | 'guard' | 'hit' | 'down' | 'rise' | 'drink'
type Segment = { group: Group; length: number }
const up = new Vector3(0,1,0)
export class HunterModel {
  root = new Group()
  private posture = new Group()
  private torso = new Group()
  private head = new Group()
  private scarf = new Group()
  private weapon = new Group()
  private readonly potion: ReturnType<typeof createPotionBottle>
  private potionHand = new Vector3()
  private potionMouth = new Vector3(0,.82,.19)
  private grip = new Object3D()
  private secondGrip = new Object3D()
  private heel = new Object3D()
  private tip = new Object3D()
  private shoulders: Segment[] = []
  private arms: Segment[] = []
  private thighs: Group[] = []
  private shins: Group[] = []
  private elbow = new Vector3()
  private hand = new Vector3()
  private shoulder = new Vector3()
  private dir = new Vector3()
  private readonly swordAnimation=new SwordAnimation()
  private lastSwordPose?:SwordPose
  private blendTime=0
  private readonly blendGrip=new Vector3()
  private blendJoints:{joint:Object3D;from:Quaternion}[]=[]
  private stride = 0
  private readonly standardMeshes:Mesh[]=[]
  private readonly costumes=new Map<string,Promise<HunterCostume>>()
  private readonly decodedCostumes=new Map<string,HunterCostume>()
  private requestedCostume?:string
  private costume?:HunterCostume
  private reaper?:ReaperModel
  mimic?:MimicModel
  private pranksterModel?:PranksterModel
  private prankster=false
  private readonly trick=new TrickMotion()
  setTrickPose(...args:Parameters<TrickMotion['sample']>) { this.trick.sample(...args) }
  lightPrankster(amount:number) { this.pranksterModel?.illuminate(amount) }
  pranksterEcho(root:Group) { this.pranksterModel?.afterimage(root) }
  pranksterMuzzle(out:Vector3) { return this.weapon.localToWorld(out.set(0,.30,.015)) }
  carryPranksterFirecracker(marker:Group) {
    const hand=this.arms[0].group
    if(marker.parent===hand) return
    hand.add(marker)
    marker.position.set(0,-.345,.045)
  }
  private naganotama?:NaganotamaModel
  private sniper=false
  private rifleMotion:RifleMotion='idle'
  private rifleTime=0
  sniperPitch=0
  private riflePower=0
  setSniperMotion(motion:RifleMotion,time:number,power:number) {
    this.rifleMotion=motion; this.rifleTime=time; this.riflePower=power
  }
  cancelSniperMotion() {this.setSniperMotion('idle',0,0)}
  private rifle?:Group
  private sniperModel?:SniperModel
  private sniperModelLoad?:Promise<void>
  private rifleTip=new Object3D()
  private readonly pranksterHand=new Vector3()
  reaperBranch?:Branch
  private scythePose?:ReaperPose
  reaperBlood=false
  private readonly costumeRig={
    posture:this.posture,torso:this.torso,head:this.head,weapon:this.weapon,
    thighs:this.thighs,shins:this.shins,shoulders:[] as Group[],arms:[] as Group[],
  }

  constructor(traveler = false) {
    this.potion=createPotionBottle(traveler?0x7dc8eb:undefined)
    const iron = new MeshStandardMaterial({ color: '#85948a', roughness: .42, metalness: .27 })
    const edge = new MeshStandardMaterial({ color: '#dbd8be', roughness: .33, metalness: .55 })
    const cloth = new MeshStandardMaterial({ color: '#294342', roughness: .94 })
    const leather = new MeshStandardMaterial({ color: '#372e24', roughness: .91 })
    const gold = new MeshStandardMaterial({ color: '#b49050', roughness: .55, metalness: .42 })
    const red = new MeshStandardMaterial({ color: '#a54734', roughness: .93 })
    const dark = new MeshStandardMaterial({ color: '#141d1c', roughness: .65 })
    const box = (parent: Object3D, m: MeshStandardMaterial, w: number,h: number,d: number,x=0,y=0,z=0) => {
      const mesh = new Mesh(new BoxGeometry(w,h,d),m)
      mesh.position.set(x,y,z); mesh.castShadow = true; parent.add(mesh); return mesh
    }
    const oval = (parent: Object3D, m: MeshStandardMaterial, w: number,h: number,d: number,x=0,y=0,z=0) => {
      const mesh = new Mesh(new DodecahedronGeometry(1,0),m)
      mesh.position.set(x,y,z); mesh.scale.set(w,h,d); mesh.castShadow = true; parent.add(mesh); return mesh
    }
    this.root.add(this.posture)
    this.posture.add(this.torso, this.weapon)
    this.torso.position.y = 1.04
    this.torso.add(this.potion)
    oval(this.torso,cloth,.40,.51,.25,0,.28)
    oval(this.torso,iron,.42,.36,.25,0,.41,.065)
    box(this.torso,leather,.62,.135,.48,0,-.07,0)
    box(this.torso,gold,.18,.15,.05,0,-.075,.255)
    box(this.torso,leather,.12,.73,.067,.03,.29,-.25).rotation.z = -.57
    box(this.torso,gold,.24,.11,.025,0,.4,.318)
    for(const side of [-1,1]) {
      const plate = oval(this.torso,iron,.21,.31,.17,side*.29,-.18,.065)
      plate.rotation.z = side*.15
      box(this.torso,cloth,.17,.36,.07,side*.22,-.23,.23)
      const pack = box(this.torso,leather,.16,.25,.21,side*.31,-.08,-.22)
      pack.rotation.z = side*.1
    }
    this.head.position.set(0,.76,0)
    this.torso.add(this.head)
    oval(this.head,iron,.24,.27,.225,0,.15)
    box(this.head,dark,.32,.072,.12,0,.151,.173)
    box(this.head,edge,.36,.044,.10,0,.21,.174)
    box(this.head,iron,.22,.09,.15,0,.067,.16)
    oval(this.head,red,.255,.11,.263,0,-.01,0)
    this.scarf.position.set(.11,.01,-.18)
    this.head.add(this.scarf)
    box(this.scarf,red,.19,.62,.035,.035,-.25,-.17).rotation.x = .55
    for (const side of [-1,1]) {
      const thigh = new Group(), shin = new Group()
      thigh.position.set(side*.20,1.05,.015)
      shin.position.y = -.47
      this.thighs.push(thigh); this.shins.push(shin)
      this.posture.add(thigh); thigh.add(shin)
      oval(thigh,cloth,.177,.3,.18,0,-.20,0)
      oval(shin,iron,.148,.22,.15,0,-.11,.04)
      box(shin,leather,.23,.27,.23,0,-.34,0)
      box(shin,dark,.26,.15,.39,0,-.44,.08)
      box(shin,iron,.24,.075,.20,0,-.42,.19)
      const upper = new Group(), lower = new Group()
      this.torso.add(upper,lower)
      oval(upper,iron,.224,.21,.205)
      oval(upper,cloth,.14,.24,.14,0,-.20,0)
      oval(lower,iron,.135,.22,.13,0,-.155,0)
      oval(lower,leather,.10,.12,.095,0,-.30,0)
      this.shoulders.push({group: upper,length: .38})
      this.arms.push({group: lower,length: .37})
    }
    const handle = new Mesh(new CylinderGeometry(.06,.06,.48,7),leather)
    this.weapon.add(handle)
    box(this.weapon,gold,.53,.09,.16,0,.26,0)
    box(this.weapon,iron,.22,.12,.13,0,-.25,0)
    const profile = new Shape()
    profile.moveTo(-.18,.29); profile.lineTo(.18,.29); profile.lineTo(.23,.51)
    profile.lineTo(.20,1.77); profile.lineTo(.04,2.06); profile.lineTo(-.21,1.81); profile.lineTo(-.23,.50); profile.closePath()
    const blade = new Mesh(new ExtrudeGeometry(profile,{ depth: .045, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: .027, bevelThickness: .025 }),[iron,edge])
    blade.position.z = -.025
    blade.castShadow = true; this.weapon.add(blade)
    box(this.weapon,edge,.064,1.42,.033,0,1.06,.04)
    box(this.weapon,gold,.16,.16,.041,0,.54,.049).rotation.z = Math.PI/4
    this.grip.position.y = .105; this.secondGrip.position.y = -.12
    this.heel.position.y = .31; this.tip.position.y = 2.06
    this.weapon.add(this.grip,this.secondGrip,this.heel,this.tip)
    this.posture.traverse(object=>{
      if(object instanceof Mesh) this.standardMeshes.push(object)
    })
    this.potion.traverse(object=>{
      if(object instanceof Mesh) this.standardMeshes.splice(this.standardMeshes.indexOf(object),1)
    })
    this.costumeRig.shoulders.push(...this.shoulders.map(segment=>segment.group))
    this.costumeRig.arms.push(...this.arms.map(segment=>segment.group))
    this.weapon.visible=!traveler
  }

  costumeNeedsLoading(skin?:HunterSkin) { return !!skin && !this.decodedCostumes.has(skin.id) }

  private loadCostume(skin:HunterSkin) {
    let loaded=this.costumes.get(skin.id)
    if(!loaded){
      loaded=(skin.compactModel?HunterCostume.load(skin.compactModel).catch(()=>HunterCostume.load(skin.model)):
        HunterCostume.load(skin.model)).then(costume=>{
        this.decodedCostumes.set(skin.id,costume)
        return costume
      }).catch(error=>{
        this.costumes.delete(skin.id)
        throw error
      })
      this.costumes.set(skin.id,loaded)
    }
    return loaded
  }

  async equipSkin(skin?:HunterSkin,keepPreviousPreview=false) {
    this.requestedCostume=skin?.id
    const costume=skin?await this.loadCostume(skin):undefined
    if(this.requestedCostume!==skin?.id){
      if(skin && costume && costume!==this.costume)this.releaseCostume(skin.id,costume)
      return
    }
    if(this.costume===costume){
      if(!keepPreviousPreview)this.releaseInactiveCostumes()
      return
    }
    const previousPreview=keepPreviousPreview?this.costume:undefined
    this.costume?.detach()
    this.costume=costume
    this.releaseInactiveCostumes(previousPreview)
    costume?.attach(this.costumeRig)
    this.syncStandardMeshes()
  }

  // While comparing outfits, allow one detached rig. Drop it when the wardrobe closes.
  releaseInactiveCostumes(keep?:HunterCostume){
    for(const [id,previous] of this.decodedCostumes)
      if(previous!==this.costume&&previous!==keep)this.releaseCostume(id,previous)
  }

  private releaseCostume(id:string,costume:HunterCostume){
    if(this.decodedCostumes.get(id)!==costume)return
    this.decodedCostumes.delete(id)
    this.costumes.delete(id)
    costume.dispose()
  }

  appearanceTarget(slot?:string){
    if(slot==='weapon')return this.weapon
    if(slot==='torso')return this.torso
    if(slot==='head')return this.head
    return slot?this.root.getObjectByName(slot):this.root
  }

  equipReaper(model?:ReaperModel) {
    if(this.reaper===model) return
    this.reaper?.detach()
    this.reaper=model
    model?.attach(this.costumeRig)
    this.scythePose=model?new ReaperPose(this.costumeRig):undefined
    this.reaperBranch=undefined
    this.secondGrip.position.y=-.12
    this.reaperBlood=false
    this.syncStandardMeshes()
  }

  equipPrankster(active:boolean) {
    if(this.prankster===active) return
    this.trick.move=undefined; this.trick.blend=0
    this.prankster=active
    if(active) this.pranksterModel??=new PranksterModel(this.costumeRig)
    this.pranksterModel?.show(active)
    this.syncStandardMeshes()
  }

  equipMimic(active:boolean) {
    if(active && !this.mimic) {
      this.mimic=new MimicModel()
      this.root.add(this.mimic.root)
    }
    if(this.mimic) this.mimic.root.visible=active
  }

  tachiModel?:TachiModel
  private tachiLoad?:Promise<void>
  prepareTachi(){
    return this.tachiLoad ??= TachiModel.load().then(model=>{
      this.tachiModel=model;this.root.add(model.root);model.root.visible=false
    }).catch(error=>{this.tachiLoad=undefined;throw error})
  }

  prepareSniper() {
    return this.sniperModelLoad ??= SniperModel.load(this.costumeRig).then(model=>{
      this.sniperModel=model
      model.show(this.sniper)
      if(this.rifle) this.rifle.visible=false
      this.syncStandardMeshes()
    }).catch(error=>{ this.sniperModelLoad=undefined; throw error })
  }

  private syncStandardMeshes() {
    const stock=!this.costume && !this.reaper && !this.prankster
    for(const mesh of this.standardMeshes) mesh.visible=stock &&
      !(this.sniper && (this.sniperModel || mesh.parent===this.weapon))
  }

  equipSniper(active:boolean) {
    this.cancelSniperMotion()
    this.sniper=active
    if(active && !this.rifle && !this.sniperModel) {
      const rifle=this.rifle=new Group()
      const body=new MeshStandardMaterial({color:0x283d49,metalness:.52,roughness:.42})
      const trim=new MeshStandardMaterial({color:0x73e4ef,emissive:0x148191,emissiveIntensity:.56})
      const box=(w:number,h:number,d:number,x:number,y:number,z:number,mat=body)=>{
        const mesh=new Mesh(new BoxGeometry(w,h,d),mat)
        mesh.position.set(x,y,z); mesh.castShadow=true; rifle.add(mesh)
      }
      box(.17,.18,.53,0,0,.11)
      box(.14,.17,.43,0,-.045,-.34)
      box(.08,.09,.65,0,.026,.64)
      box(.12,.12,.14,0,.026,.98)
      box(.13,.10,.29,0,.16,.10)
      box(.085,.12,.14,0,.09,.10)
      box(.13,.16,.11,0,-.14,.05)
      box(.177,.029,.34,0,.036,.16,trim)
      box(.095,.091,.040,0,.164,.255,trim)
      this.weapon.add(rifle)
    }
    this.sniperModel?.show(active)
    if(this.rifle) this.rifle.visible=active && !this.sniperModel
    if(active) {
      this.rifleTip.position.set(0,.024,1.06)
      this.weapon.add(this.rifleTip)
    } else this.rifleTip.removeFromParent()
    this.grip.position.set(0,active&&this.sniperModel?-.095:.105,active&&this.sniperModel ? .025 : 0)
    this.syncStandardMeshes()
  }

  sniperMuzzle(out:Vector3) { return this.rifleTip.getWorldPosition(out) }

  equipNaganotama(active:boolean) {
    if(active && !this.naganotama) {
      this.naganotama=new NaganotamaModel()
      this.root.add(this.naganotama.root)
    }
    if(this.naganotama) this.naganotama.root.visible=active
  }
  tamaQuality(limit:number){if(this.naganotama)this.naganotama.budget=limit}
  poseNaganotama(...args:Parameters<NaganotamaModel['pose']>) { this.naganotama?.pose(...args) }

  showSword(visible:boolean) { this.posture.visible=visible }
  poseTraveler(dt: number, sip: number, lookUp: number, flee: number) {
    this.pose(flee>0?'run':sip>0?'drink':'idle',sip,dt,0,flee)
    this.head.rotation.x-=lookUp*.88
    this.torso.rotation.x-=lookUp*.17
  }

  hidePotion() { this.potion.visible=false }

  pose(state: HunterPose, p: number, dt: number, combo: number, moving: number, dodgeBack = false, planting=false, reloading=false, art?:SwordPose, side=1) {
    if(this.mimic?.root.visible) return this.mimic.pose(state,p,dt,moving)
    if(art!==this.lastSwordPose) {
      if(!this.blendJoints.length) this.blendJoints=[this.weapon,this.torso,this.head,...this.thighs,...this.shins].map(joint=>({joint,from:new Quaternion()}))
      this.blendGrip.copy(this.weapon.position)
      for(const {from,joint} of this.blendJoints) from.copy(joint.quaternion)
      this.blendTime=.085
      this.lastSwordPose=art
    }
    const lastStep=Math.floor((this.stride + Math.PI*.5) / Math.PI)
    this.stride += dt * (this.prankster?14.3:11.3)
    const run = state === 'run' ? moving : 0
    const step = Math.sin(this.stride)*run
    const recover = state === 'rise' ? smooth(p) : 0
    this.posture.position.y = -.05 + Math.abs(step) * .047
    this.posture.rotation.set(0,0,0)
    this.torso.rotation.set(run*.115,0,0)
    this.head.rotation.x = 0
    this.head.rotation.y = step*.07
    this.scarf.rotation.x = -.35 - run*.75 + Math.sin(this.stride)*.10
    this.scarf.rotation.z = Math.cos(this.stride)*.12
    this.thighs[0].rotation.x = step*.74
    this.thighs[1].rotation.x = -step*.74
    this.shins[0].rotation.x = Math.max(0,-step)*.89
    this.shins[1].rotation.x = Math.max(0,step)*.89
    let wx = .60, wy = 1.17, wz = .13, pitch = -.56, bank = -.35
    this.potion.visible=state==='drink'
    if (state==='drink') {
      const sip=potionSip(p*healingPotion.duration)
      wy=mix(1.17,.98,sip)
      pitch=mix(-.56,-.97,sip)
      this.head.rotation.x=-.22*sip
      this.potionHand.set(mix(-.43,-.12,sip),mix(-.14,.70,sip),mix(.10,.33,sip))
      posePotion(this.potion,this.potionHand,this.potionMouth,sip)
    }
    if (run) { wx = .56; wy = .99; wz = -.13; pitch = -1.02; bank = -.42 }
    if (state === 'swing') {
      // p = 0..1 windup, 1..2 active, 2..3 recovery.
      const a = p < 1 ? smooth(p) : p < 2 ? smooth(p-1) : smooth(p-2)
      const reverse = combo === 1 ? -1 : 1
      const overhead = combo >= 2
      if (p < 1) {
        wx = mix(.6, .54*reverse,a); wy = mix(1.17,1.58,a); wz = mix(.13,-.29,a)
        pitch = mix(-.56,overhead ? -1.42 : -.27,a); bank = mix(-.35, -.96*reverse,a)
      } else if (p < 2) {
        wx = mix(.54*reverse,-.52*reverse,a); wy = mix(1.58,overhead ? .76 : 1.21,a); wz = mix(-.29,.77,Math.sin(a*Math.PI*.5))
        pitch = mix(overhead ? -1.42 : -.27,overhead ? 1.82 : 1.10,a); bank = mix(-.96*reverse,.92*reverse,a)
      } else {
        wx = mix(-.52*reverse,.60,a); wy = mix(overhead ? .76 : 1.21,1.17,a); wz = mix(.77,.13,a)
        pitch = mix(overhead ? 1.82 : 1.10,-.56,a); bank = mix(.92*reverse,-.35,a)
      }
      this.torso.rotation.y = -wx*.53
      this.torso.rotation.x = (1.23-wy)*.72
      this.thighs[1].rotation.x = -.23
    }
    if (state === 'charge') {
      wx=.57; wy=mix(1.2,1.59,smooth(p*3)); wz=mix(.13,-.32,smooth(p*3))
      pitch=mix(-.56,-1.42,smooth(p*3)); bank=mix(-.35,-.96,smooth(p*3))
      this.torso.rotation.y = -.34
    }
    if (state === 'guard') { wx=.10; wy=1.27; wz=.55; pitch=.12; bank=-1.02; this.torso.rotation.x=.20 }
    if (state === 'dodge') {
      const bend = Math.sin(p*Math.PI)
      this.posture.rotation.x = (p > .04 ? p*2*Math.PI : 0) * (dodgeBack ? -1 : 1)
      this.posture.position.y += 1.02*(1-Math.cos(this.posture.rotation.x)) + .05*bend
      this.thighs[0].rotation.x = this.thighs[1].rotation.x = -1.1*bend
      this.shins[0].rotation.x = this.shins[1].rotation.x = 1.45*bend
      pitch = -.86; wy = .94; wx=.46
    }
    if (state === 'hit') this.torso.rotation.x = -.28*Math.sin(p*Math.PI)
    if (state === 'down' || state === 'rise') {
      const lean = state === 'down' ? smooth(p*4) : 1-recover
      this.posture.rotation.x = -1.47 * lean
      this.posture.position.y += .27*lean
      this.thighs[1].rotation.x = .22*lean
      wy=.93; pitch=-.26
    }
    const aiming=(this.prankster || this.sniper) && !planting && (state==='swing' || state==='charge')
    if(aiming) {
      const recoil=state==='swing' && p>=1 ? Math.max(0,1-(p-1)*.7):0
      wx=.28; wy=1.39; wz=.63-recoil*.15
      pitch=0; bank=-.12
      this.torso.rotation.set(.08,-.25,0)
    }
    if(reloading && this.sniper) {
      const action=Math.sin(Math.PI*p)**.75
      wx=.28; wy=1.3-action*.18; wz=.56-action*.19
      pitch=-.26-action*.33; bank=-.14-action*.94
      this.torso.rotation.set(.16*action,-.22,.10*action)
      this.head.rotation.x=.24*action
    }
    if(this.sniper && !aiming && !reloading) {
      pitch=state==='idle' ? .61 : -.32
      bank=state==='idle' ? -.23 : -.32
      wx=.32; wz=.33
    }
    const trick=this.trick
    const active=this.prankster && trick.move!==undefined
    trick.blend=clamp(trick.blend+(active?1:-1)*dt/.075,0,1)
    const w=this.prankster? smooth(trick.blend):0
    if(w>0) {
      wx=mix(wx,.29+trick.bank*.16,w); wy=mix(wy,1.41-trick.bend*.14,w)
      wz=mix(wz,.61+.065*trick.draw-.20*trick.kick,w)
      pitch=mix(pitch,-.04-.16*trick.kick,w); bank=mix(bank,-.10+trick.bank,w)
      this.posture.position.y+=(trick.lift-trick.bend*.35)*w
      this.torso.rotation.set(mix(this.torso.rotation.x,.08+trick.bend*.38-trick.kick*.27,w),
        mix(this.torso.rotation.y,-.25+trick.twist,w),trick.bank*w)
      this.thighs[0].rotation.x+=w*(-trick.bend+trick.stride)
      this.thighs[1].rotation.x+=w*(-trick.bend-trick.stride)
      this.shins[0].rotation.x+=w*(trick.bend*1.55+Math.max(0,-trick.stride))
      this.shins[1].rotation.x+=w*(trick.bend*1.55+Math.max(0,trick.stride))
      this.head.rotation.y-=w*trick.twist*.6
      wz-=trick.seat*w
    }
    const motion=this.rifleMotion, t=this.rifleTime, q=this.riflePower
    const focus=motion==='linked'||motion==='reaim'||motion==='focus'
    const scan=motion==='scan'||motion==='observe'||motion==='evadeScan'
    const travel=motion==='escape'||motion==='step'||motion==='recoil'
    const afterFire=motion==='fire'?t:motion==='recoil'?t-.08:motion==='observe'?t-.13:-1
    const kick=afterFire<0?0:Math.exp(-afterFire*12)*(motion==='fire'?.35+.75*q:.51)
    const working=this.sniper && (focus||scan||travel||motion==='fire')
    const planted=this.sniper && (working||reloading||state==='idle'||state==='guard')
    if(working){
      const breath=Math.sin(this.stride*.54)*.014*(focus?1-q:0)
      const landing=motion==='reaim'?Math.exp(-t*9):travel?Math.sin(Math.PI*p):0
      wx=.235; wy=1.51+breath-kick*.045; wz=.43-kick*.145
      pitch=clamp(this.sniperPitch,-.52,.52)-kick*.29+breath; bank=-.055-kick*.065
      const turn=(motion==='reaim'?Math.exp(-t*7):0)
      this.torso.rotation.set(.095+.055*q-.27*kick+.11*landing,-.21+.16*turn,.05*landing)
      this.head.rotation.set(.045-.13*kick,.11-.09*turn,-.055)
      for(let i=0;i<2;i++){
        const bend=.16+.12*q+.30*landing+(i?.25:.14)*kick
        this.thighs[i].rotation.x=-bend+(i?.06:-.06)
        this.shins[i].rotation.x=2*bend
      }
    }
    if(this.sniper && this.sniperModel) {
      this.sniperModel.blendBody(dt,kick>.45?42:22)
    }
    if(planted){
      let floor=Infinity
      for(let i=0;i<2;i++){
        const hip=this.thighs[i].rotation.x, shin=this.shins[i].rotation.x
        floor=Math.min(floor,1.05-.47*Math.cos(hip)-.29*Math.cos(hip+shin)-.297)
      }
      this.posture.position.y=-floor
    }
    if(this.reaper && state==='swing') {
      const sweep=p<1?smooth(p):p<2?1-2*smooth(p-1):-1+smooth(p-2)
      this.weapon.rotation.set(pitch,sweep*.62,bank,'YXZ')
    } else this.weapon.rotation.set(pitch,0,bank,'YXZ')
    this.weapon.position.set(wx,wy,wz)
    if(art) {
      const a=this.swordAnimation
      a.sample(art,p,side)
      this.weapon.quaternion.copy(a.rotation);this.weapon.position.copy(a.grip)
      this.torso.rotation.set(a.bend,a.twist,-.12*a.twist)
      this.head.rotation.set(-.45*a.bend,-.43*a.twist,0)
      const lead=side<0?0:1
      this.thighs[lead].rotation.x=-a.knee;this.shins[lead].rotation.x=.92*a.knee
      this.thighs[1-lead].rotation.x=.36*a.knee;this.shins[1-lead].rotation.x=.29*a.knee
      this.posture.position.y-=.11*a.knee
    }
    if(this.blendTime>0) {
      this.blendTime=Math.max(0,this.blendTime-dt)
      const weight=smooth(this.blendTime/.085)
      this.weapon.position.lerp(this.blendGrip,weight)
      for(const {joint,from} of this.blendJoints) joint.quaternion.slerp(from,weight)
    }
    if(this.reaper && this.scythePose) {
      const branch=state==='swing'?this.reaperBranch:undefined
      this.secondGrip.position.y=-.12+this.scythePose.apply(branch,p,dt)
      this.reaper.pose(dt,run,state==='swing'&&p>1&&p<2?Math.sin((p-1)*Math.PI):0,this.reaperBlood,this.torso.rotation.y,branch==='pin')
    }
    if(this.sniper)this.sniperModel?.blendWeapon(this.weapon,dt,kick>.4?65:26)
    this.posture.updateMatrixWorld(true)
    this.placeArm(1,this.grip,false)
    let leftHand=state==='drink'?this.potionHand:undefined
    if(this.reaperBranch==='bloodArc' && state==='swing' && p<.82) {
      const grip=this.torso.worldToLocal(this.secondGrip.getWorldPosition(this.hand))
      leftHand=grip.lerp(this.potionHand.set(-.16,.28,.27),Math.sin(Math.PI*p/.82))
    }
    if(this.sniper && reloading) leftHand=this.torso.worldToLocal(this.weapon.localToWorld(this.pranksterHand.set(-.06,-.12-.20*Math.sin(Math.PI*p),.15)))
    if(this.sniper && (aiming||working)) leftHand=this.torso.worldToLocal(this.weapon.localToWorld(this.pranksterHand.set(0,-.08,.37)))
    if(this.prankster) {
      const draw=state==='charge'?p : aiming && p<1 ? p*.65:0
      const pouch=this.pranksterModel!.draw(mix(draw,trick.draw,w),w*trick.pack,dt)
      if(aiming || w>0) {
        leftHand=this.torso.worldToLocal(this.weapon.localToWorld(this.pranksterHand.copy(pouch)))
        leftHand.lerp(trick.waist,trick.load*w).lerp(trick.palm,trick.reach*w)
      }
    }
    this.placeArm(0,this.secondGrip,state === 'run' || state === 'idle' || state === 'dodge',leftHand)
    if(this.sniper) this.sniperModel?.pose(this.stride,run,motion,t,q,dt,kick,this.thighs,this.shins,planted)
    this.costume?.pose(this.costumeRig)
    return run > .18 && lastStep !== Math.floor((this.stride + Math.PI*.5) / Math.PI)
  }
  private placeArm(i: number, grip: Object3D, free: boolean, handTarget?:Vector3) {
    const side = i === 0 ? -1 : 1
    const shoulder = this.shoulder.set(side*.38,.45,0)
    const hand = handTarget ?? (free ? this.hand.set(-.43,-.14,.05 + Math.sin(this.stride)*.08) : this.torso.worldToLocal(grip.getWorldPosition(this.hand)))
    const elbow = this.elbow.copy(shoulder).lerp(hand,.49)
    elbow.x += side*.15; elbow.y -= .17; elbow.z -= .05
    this.placeSegment(this.shoulders[i], shoulder, elbow)
    this.placeSegment(this.arms[i], elbow, hand)
  }
  private placeSegment(segment: Segment, start: Vector3, end: Vector3) {
    segment.group.position.copy(start)
    this.dir.subVectors(start,end)
    segment.group.scale.y = clamp(this.dir.length()/segment.length,.55,1.5)
    segment.group.quaternion.setFromUnitVectors(up,this.dir.normalize())
  }
  blade(start: Vector3, end: Vector3) {
    if(this.reaper) {
      this.weapon.localToWorld(start.copy(scytheHeel))
      this.weapon.localToWorld(end.copy(scytheTip))
      return
    }
    this.heel.getWorldPosition(start); this.tip.getWorldPosition(end)
  }
}
