import { AnimationClip, Euler, Object3D, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'
import { smooth } from '../math'

// Key poses use anatomical channels: turn, forward lean, stance compression, then
// reach and inward sweep for each arm. Local joint rotations preserve the imported rig.
type Pose=readonly [number,number,number,number,number,number,number]
type Key=readonly [number,Pose]
const rest:Pose=[0,0,0,.12,.08,.13,.09]
const gather:Pose=[-.18,-.14,.32,.63,.89,.58,.92]
const coil:Pose=[.32,.18,.68,.81,1.1,.64,1.02]
const push:Pose=[-.08,.24,.24,1.5,.36,1.42,.35]
const recoil:Pose=[.14,-.22,.41,.86,.48,.88,.4]
const spread:Pose=[-.22,-.16,.29,1.05,-.86,1.18,-.93]
const crown:Pose=[.13,-.39,.18,2.55,.18,2.46,.24]
const slam:Pose=[-.22,.52,.91,.83,-.52,1.00,-.43]
const left:Pose=[.58,.17,.36,.29,.8,1.56,.12]
const right:Pose=[-.6,.22,.3,1.63,.18,.45,.72]
const clips:Record<string,Key[]>={
  Focus:[[0,rest],[.10,gather],[.24,coil],[.35,push],[.43,recoil],[.54,[.08,-.06,.19,.63,.31,.69,.26]],[.70,rest]],
  Twin:[[0,gather],[.08,[-.32,-.12,.41,.57,.92,.76,.6]],[.15,left],[.22,[.16,-.12,.48,.91,.78,.54,.67]],[.30,right],[.37,[-.23,-.18,.42,.88,.42,.38,.58]],[.55,rest]],
  Cross:[[0,gather],[.08,[.42,.22,.9,.35,.8,.58,.35]],[.22,[-.45,-.2,.28,.93,-.83,.35,.65]],[.32,[-.25,.08,.45,.68,-.46,.55,.38]],[.37,[.10,.25,.92,.41,.14,.72,.21]],[.42,rest]],
  Quick1:[[0,gather],[.08,coil],[.15,spread],[.23,recoil],[.42,rest]],
  Quick2:[[0,gather],[.15,coil],[.29,[.36,-.13,.44,1.21,.67,1.39,.77]],[.40,spread],[.52,recoil],[.69,[-.08,.08,.21,.77,-.34,.63,-.25]],[.92,rest]],
  Quick3:[[0,gather],[.15,coil],[.40,[.06,-.17,.59,1.31,.87,1.25,.84]],[.65,crown],[.80,slam],[.95,[.09,.34,.75,.52,-.16,.72,-.21]],[1.28,recoil],[1.72,rest]],
}
function sample(keys:Key[],t:number):number[] {
  const j=keys.findIndex(k=>k[0]>=t)
  if(j<1)return [...(j===0?keys[0]:keys[keys.length-1])[1]]
  const [a,p]=keys[j-1],[b,q]=keys[j],f=smooth((t-a)/(b-a))
  return p.map((v,i)=>v+(q[i]-v)*f)
}
export function flareMotions(scene:Object3D) {
  return Object.entries(clips).map(([name,keys])=>{
    const duration=keys[keys.length-1][0]
    const times=[...new Set([...keys.map(k=>k[0]),...Array.from({length:Math.ceil(duration*45)},(_,i)=>i/45)])].sort((a,b)=>a-b)
    const tracks=[]
    const rot=new Quaternion(),delta=new Quaternion(),euler=new Euler()
    const nodes=['torso','head','arm1','arm-1','forearm1','forearm-1','Wrist_1','Wrist_-1','leg1','leg-1','shin1','shin-1','foot1','foot-1','tail1','tail-1','cape1','cape-1']
    for(const joint of nodes){
      const node=scene.getObjectByName(joint)
      if(!node)continue
      const values:number[]=[]
      for(const t of times){
        const secondary=joint.startsWith('tail')||joint.startsWith('cape')
        const [twist,lean,knee,r,rs,l,ls]=sample(keys,Math.max(0,t-(secondary?.045:0)))
        const sign=joint.includes('-')?-1:1,reach=sign===1?r:l,sweep=sign===1?rs:ls
        if(joint==='torso')euler.set(lean,twist,-twist*.29)
        else if(joint==='head')euler.set(-lean*.52,-twist*.70,twist*.15)
        else if(joint.startsWith('arm'))euler.set(-reach,-sign*sweep*.45,sign*(-sweep*.63+.16))
        else if(joint.startsWith('forearm'))euler.set(-.18-.85*Math.max(0,sweep)+reach*.10,-sign*sweep*.28,-sign*sweep*.45)
        else if(joint.startsWith('Wrist'))euler.set(-.17+reach*.19,sign*sweep*.35,sign*(.12+sweep*.22))
        else if(joint.startsWith('leg'))euler.set(-knee*.50,twist*.13,sign*knee*.14)
        else if(joint.startsWith('shin'))euler.set(knee*.98,0,0)
        else if(joint.startsWith('foot'))euler.set(-knee*.48,0,-sign*knee*.12)
        else euler.set(-lean*.58-knee*.12,-twist*.65,sign*(knee*.17+Math.abs(twist)*.16))
        rot.copy(node.quaternion).multiply(delta.setFromEuler(euler)).toArray(values,values.length)
      }
      tracks.push(new QuaternionKeyframeTrack(joint+'.quaternion',times,values))
    }
    const root=scene.getObjectByName('root')
    if(root){
      const values=times.flatMap(t=>{const [twist,,knee]=sample(keys,t);return [root.position.x+twist*.036,root.position.y-knee*knee*.083,root.position.z]})
      tracks.push(new VectorKeyframeTrack('root.position',times,values))
    }
    return new AnimationClip(name,duration,tracks)
  })
}
