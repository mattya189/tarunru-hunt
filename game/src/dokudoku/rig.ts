import { Euler, Group, PropertyBinding, Quaternion, Vector3 } from 'three'
import { clamp, mix, smooth } from '../math'

export type KokkoPose = Partial<Record<'stride'|'gait'|'pitch'|'bank'|'crouch'|'neck'|'head'|'spread'|'flap'|'tuck'|'talon'|'strike'|'twist'|'tailLift'|'tailSwing'|'tailSnap'|'vibe'|'spin'|'collapse'|'shake',number>>

export function prepareKokko(asset: Group) {
  const q = new Quaternion(), e = new Euler(0,0,0,'YXZ')
  const axis = new Vector3(1,0,0)
  const bind=(name:string)=>{
    const bone=asset.getObjectByName(PropertyBinding.sanitizeNodeName(name))
    if(!bone) throw new Error('Dokudoku rig: '+name)
    const rest=bone.quaternion.clone(), origin=bone.position.clone()
    return {bone,rest,origin,turn(x:number,y:number,z:number){
      bone.quaternion.copy(rest).multiply(q.setFromEuler(e.set(x,y,z,'YXZ')))
    }}
  }
  const root=bind('Root'), pelvis=bind('Pelvis'), chest=bind('Thorax'), neck=bind('Neck'), head=bind('Head')
  const whiskers=Array.from({length:27},(_,i)=>bind('Barbel.'+String(i).padStart(2,'0')))
  const tail=Array.from({length:8},(_,i)=>bind('Tail.'+String(i).padStart(2,'0')))
  const legs=['R','L'].map((letter,index)=>({
    sign:index?1:-1,
    joints:['Thigh','Shin','Hock','Foot'].map(name=>bind(name+'.'+letter)),
    toes:Array.from({length:4},(_,i)=>bind('Digit'+i+'.'+letter)),
    wing:['Wing','WingElbow','Carpus','WingHand'].map(name=>bind(name+'.'+letter)),
  }))
  return (t:number,p:KokkoPose)=>{
    const {stride=0,gait=0,pitch=0,bank=0,crouch=0,neck:stretch=0,head:nod=0,spread=0,flap=0,tuck=0,talon=0,strike=0,twist=0,
      tailLift=0,tailSwing=0,tailSnap=0,vibe=0,spin=0,collapse=0,shake=0}=p
    const breathing=Math.sin(t*3.2), tremor=Math.sin(t*41)*shake
    root.turn(pitch,0,bank+collapse*1.29)
    // Separate full rotation from the ground banking quaternion, so a somersault does not yaw-flip.
    if(spin) root.bone.quaternion.premultiply(q.setFromAxisAngle(axis,spin))
    root.bone.position.copy(root.origin)
    root.bone.position.y+=crouch+.055*Math.abs(stride)*(1-Math.cos(gait*2))-.14*collapse
    pelvis.turn(-.11*pitch+.056*Math.sin(gait)*stride,-twist*.23,-.08*bank)
    chest.turn(-.16*breathing*.14-stretch*.16+tremor*.035,twist*.53,-bank*.27+strike*.12)
    neck.turn(stretch*.54-.12*pitch+tremor*.047,twist*.68,-.21*bank)
    head.turn(nod-.31*stretch-.18*pitch,twist*.39+tremor*.072,-.20*bank)
    for(const limb of legs) {
      const {sign,joints:[upper,knee,hock,foot],toes,wing:[shoulder,elbow,carpus,tip]}=limb
      const clock=gait+(sign<0?Math.PI:0), lift=Math.max(0,Math.sin(clock-.52))*Math.abs(stride)
      const kick=Math.max(0,strike*sign), asymFlap=flap*(1+sign*bank*.23)
      const flex=.13*Math.sin(t*10-sign+.3)*Math.abs(flap)+tremor*.047
      shoulder.turn(-spread*.24+asymFlap*.28,sign*(spread*.78-tuck*.20),sign*(spread*.58+asymFlap*.67))
      elbow.turn(flex+asymFlap*.36,sign*(spread*.32+tuck*.31),sign*(spread*.44+asymFlap*.37))
      carpus.turn(-flex+.18*asymFlap,sign*(-spread*.52+.19*tuck),sign*(spread*.33-flex))
      tip.turn(-.13*asymFlap+flex,-sign*(spread*.21+flex),sign*(.27*spread+flex))
      upper.turn(.44*stride*Math.cos(clock)-tuck*.72-kick*.95+crouch*.27,sign*(.12*spread+.16*kick+collapse*.43),sign*(.16*kick+.19*collapse))
      knee.turn(-.83*lift+tuck*1.04+kick*.37-crouch*.4,0,0)
      hock.turn(.91*lift-tuck*.61+kick*.78-talon*.30,0,0)
      foot.turn(-.42*lift+tuck*.37-talon*.60-kick*.51,sign*.16*kick,0)
      toes.forEach((bone,i)=>bone.turn((tuck*.59-talon*.69-kick*.81)*(1-i*.08)+Math.sin(t*9-i*.65)*(.025+vibe*.04),sign*(i-1.5)*(talon*.09+kick*.12),0))
    }
    tail.forEach((joint,i)=>{
      const along=i/7, phase=t*(5+vibe*7)-i*.62
      const whiplash=tailSnap*Math.cos(along*1.6-.57)
      joint.turn(tailLift*mix(.36,.12,along)+whiplash*mix(.14,.29,along),
        tailSwing*mix(.46,.18,along)+Math.sin(phase)*(.033+vibe*.045)*mix(.55,1.4,along),
        Math.sin(phase-.83)*(.018+vibe*.027)*along-bank*.13+twist*.07)
    })
    whiskers.forEach((bone,i)=>{
      const pulse=Math.sin(t*(6+vibe*11)-i*.41)
      const drag=(stretch*.38+flap*.20+shake*.08)*Math.sin(i*1.7)
      bone.turn(pulse*(.033+vibe*.085)+drag,Math.cos(t*7-i*.63)*(.021+vibe*.051),pulse*.03+.065*tailSnap)
    })
  }
}

export function beat(t:number, start:number, peak:number, end:number) {
  return t<=peak ? smooth(clamp((t-start)/(peak-start),0,1)) : 1-smooth(clamp((t-peak)/(end-peak),0,1))
}
