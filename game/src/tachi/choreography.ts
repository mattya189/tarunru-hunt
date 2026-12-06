import { AnimationClip, Euler, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'

// time, pelvic yaw, crouch, lift, leading foot, torso coil, sword elevation, arm sweep.
// Horizontal travel belongs exclusively to the collision controller.
type Pose = readonly [number,number,number,number,number,number,number,number]
const choreography:Record<string,readonly Pose[]>={
  Leap:[
    [0,-.16,.10,0,.2,-.25,.25,-.22],[.08,-.34,.22,0,.55,-.53,.10,-.66],
    [.18,-.26,.07,.11,-.62,-.34,.14,-.72],[.30,.47,.035,.18,.88,.55,1.32,.79],
    [.40,.58,.055,.17,.70,.18,1.85,.47],[.53,-.24,.13,.025,-.48,-.65,.32,-.66],
    [.59,-.30,.21,0,-.50,-.32,.24,-.48],[.70,-.08,.065,0,.10,-.12,.62,-.18]],
  TwinMoon:[
    [0,.39,.12,0,.72,.42,.41,.60],[.10,.53,.16,0,.64,.55,.61,.80],
    [.28,-.62,.09,0,-.15,-.77,.80,-.96],[.38,-.76,.17,0,-.59,-.55,1.17,-.83],
    [.42,-.72,.19,0,-.75,-.49,1.44,-.78],[.63,.57,.10,0,.86,.75,.34,.91],
    [.73,.68,.14,0,.72,.34,.24,.72],[.85,.12,.06,0,.22,.05,.59,.13]],
  CounterMoon:[
    [0,.46,.10,0,-.53,.45,.70,.83],[.10,.21,.14,0,-.75,-.26,.77,.59],
    [.23,-.67,.09,0,-.32,-.73,.65,-.93],[.27,-.75,.13,0,.20,-.49,.68,-.72],
    [.40,.63,.10,0,.68,.71,.78,.88],[.53,.54,.23,0,.42,.34,1.46,.58],
    [.72,-.60,.11,0,-.89,-.71,.28,-.85],[.80,-.67,.15,0,-.65,-.36,.18,-.60],
    [.90,-.12,.06,0,.05,-.07,.59,-.12]],
  Whirl:[
    [0,-.31,.13,0,.23,-.34,.62,-.67],[.08,-.50,.18,0,.64,-.58,.57,-.91],
    [.16,1.40,.08,.015,-.10,.57,.68,.40],[.23,3.05,.07,.01,-.63,.47,.72,.84],
    [.32,3.19,.15,0,-.80,-.46,.62,-.74],[.40,4.68,.085,.02,.06,.63,.72,.50],
    [.48,6.16,.08,0,.62,.51,.65,.86],[.53,6.49,.14,0,.44,.16,.49,.53],
    [.58,6.29,.07,0,.19,-.04,.61,.08]],
  Retreat:[
    [0,.36,.10,0,.64,.44,.38,.73],[.08,.51,.22,0,.92,.48,.64,.79],
    [.20,-.57,.055,.115,-.52,-.77,.75,-.90],[.30,-.47,.08,.19,-.73,-.32,.83,-.61],
    [.38,-.32,.12,.06,-.91,-.22,.67,-.37],[.45,-.21,.21,0,-.65,-.13,.57,-.26],
    [.55,-.09,.06,0,-.13,-.10,.62,-.11]]
}
export const blendTimes:Record<string,number>={Leap:.055,TwinMoon:.05,CounterMoon:.045,Whirl:.045,Retreat:.06}
export function attackClips(){
  return Object.entries(choreography).map(([name,keys])=>{
    const rotations=new Map<string,number[]>(), positions:number[]=[], times:number[]=[]
    const rotation=new Quaternion(), euler=new Euler(0,0,0,'YXZ')
    function bone(id:string,x:number,y:number,z:number){
      let values=rotations.get(id)
      if(!values){values=[];rotations.set(id,values)}
      rotation.setFromEuler(euler.set(x,y,z,'YXZ'))
      const n=values.length
      if(n && values[n-4]*rotation.x+values[n-3]*rotation.y+values[n-2]*rotation.z+values[n-1]*rotation.w<0)
        values.push(-rotation.x,-rotation.y,-rotation.z,-rotation.w)
      else values.push(rotation.x,rotation.y,rotation.z,rotation.w)
    }
    let lag=keys[0][5],prevYaw=keys[0][1]
    for(const [time,yaw,bend,lift,step,coil,raise,sweep] of keys){
      times.push(time)
      const turn=Math.max(-1,Math.min(1,yaw-prevYaw)),drag=(lag-coil)*.40-turn*.25
      positions.push(step*.027,.96-bend+lift,step*.035)
      bone('Pelvis',bend*.75,yaw,-step*.062)
      bone('Spine',bend*.8,coil*.42,-sweep*.09)
      bone('Chest',-.13+raise*.06,coil*.52,-sweep*.12)
      bone('Neck',-.03,-coil*.26,step*.04)
      bone('Head',-.08,-coil*(name==='CounterMoon'?.68:.38)-turn*.21,.02)
      for(const side of ['R','L'] as const){
        const sign=side==='R'?-1:1, stride=step*sign
        const flex=Math.sqrt(bend/.82)*1.48
        bone('Thigh'+side,-flex-stride*.35,-turn*.12,sign*(.09+bend*.36))
        bone('Shin'+side,flex*2+Math.max(0,stride)*.27,0,0)
        bone('Foot'+side,-flex+stride*.20,turn*.12,-sign*.065)
        const right=side==='R'
        bone('Upper'+side,-.95-raise*.58,coil*.12,sign*(right?.25:.12)-sweep*.30)
        bone('Fore'+side,-.72-raise*.13,sign*(.25+sweep*.13),-sign*.28)
        bone('Hand'+side,.33+raise*.18,sweep*.39,sign*.07)
        bone('Bob'+side,drag*.29,drag*.17,-sign*lift*.42)
        bone('Sleeve'+side,.08-raise*.18,drag*.36,sign*(bend+lift)*.62)
        bone('Hem'+side,-stride*.12+drag*.12,drag*.50,sign*(Math.abs(turn)*.21+lift*.34))
        bone('Skirt'+side,-Math.max(0,stride)*.20,drag*.32,sign*(.05+lift*.36))
        bone('Train'+side,-.11-drag*.22-lift*.8,drag*.45,sign*Math.abs(turn)*.27)
        bone('TrainTip'+side,-.10+lag*.16,drag*.58,sign*(lift*.43+Math.abs(turn)*.16))
        bone('ObiCord'+side,drag*.41,drag*.3,sign*lift*.46)
      }
      bone('HairRibbon',drag*.48,drag*.51,.10+Math.abs(turn)*.15)
      bone('HairRibbonTip',lag*.21,drag*.70,lift*.37)
      prevYaw=yaw;lag=coil
    }
    const tracks=[...rotations].map(([id,values])=>new QuaternionKeyframeTrack(id+'.quaternion',times,values))
    return new AnimationClip(name,keys[keys.length-1][0],[...tracks,new VectorKeyframeTrack('Pelvis.position',times,positions)])
  })
}
