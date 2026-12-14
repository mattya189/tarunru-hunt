import { AnimationClip, Euler, InterpolateSmooth, NumberKeyframeTrack, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'
import type { MonsterData } from '../config'
import { tutorialId, type KogobonAttack } from './config'

export const usesKogobonFundamentals=(data:MonsterData)=>data.id===tutorialId || ((data.id==='kogobon'||data.id==='kogobon-d-infected') && data.soloImpactTuned===true)

export const fundamentals:Record<KogobonAttack,{damage:number;windup:number;hint:string}>={
  scream:{damage:16,windup:2.4,hint:'構えを見たらガード'},
  slam:{damage:28,windup:2,hint:'歩いて円の外へ'},
  jump:{damage:38,windup:2,hint:'着地点から横へ'},
}

// t, compress, stretch, inflate, flatten, bend, pitch, roll, lift, fore/aft
type Pose=readonly [number,number,number,number,number,number,number,number,number,number]
const idle:Pose=[0,.03,0,.04,0,0,0,0,0,0]
const last=(at:number,p:Pose):Pose=>[at,p[1],p[2],p[3],p[4],p[5],p[6],p[7],p[8],p[9]]
const roarReady:Pose=[1,0,.23,.62,0,.07,-.17,0,0,-.045]
const slamReady:Pose=[1,0,.32,.12,0,.18,-.31,-.02,.012,-.04]
const jumpReady:Pose=[1,.52,0,.13,.28,.12,.14,.025,0,-.035]
const roarEnd:Pose=[1,.20,0,.06,.09,.10,.105,0,0,.05]
const slamEnd:Pose=[1,.32,0,.03,.17,.06,.20,.015,0,.065]
const jumpEnd:Pose=[1,.46,0,.02,.32,.05,.26,0,0,.07]

const poses:Record<string,readonly Pose[]>={
  scream_charge:[
    idle,[.14,.11,0,.07,.04,.13,.085,.045,0,.02],[.31,.07,.07,.19,0,.19,-.032,.022,0,-.02],
    [.56,0,.16,.42,0,.13,-.13,-.025,0,-.035],[.81,0,.24,.58,0,.07,-.19,0,.008,-.045],
    [.92,.015,.21,.63,0,.09,-.165,.015,0,-.055],roarReady,
  ],
  scream_attack:[
    last(0,roarReady),[.12,0,.25,.66,0,.08,-.20,-.012,.006,-.05],
    [.18,.07,.15,.46,0,.16,-.085,.018,0,.02],
    [.25,.19,0,.35,.11,.26,.19,-.032,0,.11], // pressure pulse on this frame
    [.36,.16,0,.28,.10,.15,.115,.031,0,.085],[.49,.22,0,.18,.08,.19,.156,-.016,0,.075],
    [.65,.08,.06,.17,.04,.10,.078,.02,0,.06],[.84,.15,.03,.10,.08,.12,.13,0,0,.056],roarEnd,
  ],
  slam_charge:[
    idle,[.13,.19,0,.05,.09,.09,.09,.045,0,.014],
    [.32,.10,.05,.09,.02,.20,-.11,.09,0,-.075],
    [.51,0,.25,.10,0,.22,-.25,.04,.025,-.085],
    [.72,0,.36,.13,0,.18,-.35,-.028,.02,-.06],
    [.90,.025,.31,.11,0,.21,-.295,-.006,.022,-.045],slamReady,
  ],
  slam_attack:[
    last(0,slamReady),[.21,0,.33,.11,0,.19,-.34,-.035,.036,-.038],
    [.34,0,.40,.07,0,.13,-.15,.023,.062,.005],[.48,.035,.18,.09,.05,.11,.13,.04,.026,.064],
    [7/12,.58,0,.07,.48,.06,.33,.018,0,.134], // 0.35 s in a 0.60 s clip
    [.72,.31,.08,.09,.21,.12,.22,-.025,.016,.105],
    [.86,.39,0,.05,.24,.08,.242,.015,0,.087],slamEnd,
  ],
  jump_charge:[
    idle,[.16,.06,.06,.06,.02,.15,.04,-.07,0,.01],
    [.34,.22,0,.1,.14,.13,.11,.06,0,-.03],
    [.57,.37,0,.12,.19,.09,.10,-.024,0,-.052],
    [.75,.48,0,.14,.25,.10,.13,.018,0,-.063],
    [.91,.59,0,.11,.32,.07,.161,0,0,-.049],jumpReady,
  ],
  jump_attack:[
    last(0,jumpReady),[.13,.16,.53,.10,0,.12,-.26,.06,.39,.05],
    [.29,0,.46,.12,0,.18,-.12,-.032,.82,.07],
    [.47,.04,.28,.12,.025,.19,.08,.045,1.12,.10],
    [.66,.08,.31,.11,.045,.13,.25,-.03,.91,.12],
    [.83,0,.32,.05,.035,.09,.41,-.012,.50,.095],
    [.94,.18,.08,.06,.14,.07,.32,.012,.15,.083],jumpEnd,
  ],
  recovery:[
    [0,.27,0,.06,.15,.07,.16,0,0,.06],
    [.10,.13,.14,.09,.08,.11,.095,-.045,.025,.047],
    [.23,.19,0,.12,.12,.09,.13,.035,0,.034],
    [.39,.10,.04,.09,.06,.06,.082,-.016,0,.012],
    [.60,.056,0,.08,.038,.03,.042,.017,0,0],
    [.82,.04,0,.065,.02,.02,.022,-.013,0,0],last(1,idle),
  ],
  exhausted:[
    last(0,jumpEnd),[.06,.43,0,.11,.33,.09,.26,-.07,0,.06],[.12,.32,0,.27,.23,.17,.22,-.10,0,.055],
    [.19,.42,0,.10,.31,.08,.32,-.048,0,.05],[.26,.30,0,.24,.22,.13,.24,-.065,0,.04],
    [.34,.39,0,.08,.26,.09,.29,-.015,0,.035],[.41,.28,0,.21,.19,.12,.19,.055,0,.03],
    [.49,.37,0,.06,.23,.08,.27,.035,0,.018],[.57,.29,0,.18,.18,.09,.18,.05,0,.015],
    [.68,.32,0,.079,.19,.06,.21,.025,0,.014],[.79,.23,.09,.13,.135,.04,.117,0,0,.01],
    [.90,.115,.08,.10,.07,.03,.055,-.01,0,0],last(1,idle),
  ],
}

/** The single-mesh creature has five authored shape keys, no armature. Reuse its morphs
 * and layer timed weight shifts so mesh, collision origin and visual impact stay together. */
export function kogobonFundamentalsClips(base:AnimationClip[]) {
  const euler=new Euler(0,0,0,'YXZ'),q=new Quaternion()
  return base.map(clip=>{
    const row=poses[clip.name]
    if(!row)return clip
    const times=row.map(p=>p[0])
    return new AnimationClip(clip.name,1,[
      new NumberKeyframeTrack('elastic_body.morphTargetInfluences',times,row.flatMap(p=>p.slice(1,6)),InterpolateSmooth),
      new QuaternionKeyframeTrack('motion_root.quaternion',times,row.flatMap(p=>q.setFromEuler(euler.set(p[6],0,p[7])).toArray())),
      new VectorKeyframeTrack('motion_root.position',times,row.flatMap(p=>[0,p[8],p[9]]),InterpolateSmooth),
    ])
  })
}
