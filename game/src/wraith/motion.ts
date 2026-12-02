import { Euler, Quaternion, type Object3D } from 'three'
import type { WraithMove } from './config'

// Pitch and roll of the floating body, lift, twist, then shoulder/forearm, head and shroud beats.
type Pose = readonly [number,number,number,number,number,number,number,number,number,number]
type Key = readonly [number,Pose]
type Beat = WraithMove | 'return' | 'ritual' | 'barrage' | 'eruption' | 'defeat'
const idle:Pose=[0,0,.24,0,0,0,0,0,0,0]
const sweepL:readonly Key[]=[
  [0,idle],
  [.44,[-.13,.26,.37,-.48,-.45,.1,1.1,-.35,-.18,.22]],
  [.76,[-.18,.32,.49,-.69,-.59,.2,1.26,-.51,-.24,.35]],
  [1,[.3,-.45,.21,.45,.96,-.37,-1.18,.34,.26,-.45]],
]
const mirror=(p:Pose):Pose=>[p[0],-p[1],p[2],-p[3],p[5],p[4],-p[7],-p[6],-p[8],-p[9]]
const clips:Record<Beat,readonly Key[]>={
  trail:[[0,idle],[.28,[-.16,.1,.52,0,-.55,-.55,-.46,.46,0,.22]],[.72,[-.31,-.12,.66,.22,-.85,-.50,-.8,.77,-.22,.54]],[1,[.16,.16,.30,-.19,.47,.38,-.24,.52,.18,-.39]]],
  ambush:[[0,idle],[.31,[-.24,.27,.54,-.32,-.49,-.84,.89,-.99,-.2,.57]],...sweepL.slice(1)],
  claws:sweepL,
  return:[[0,sweepL[3][1]],[.22,[.08,-.25,.19,.32,.58,-.32,-.72,.85,.16,-.30]],...[.52,.77,1].map((t,i)=>[t,mirror(sweepL[i+1][1])] as Key)],
  pull:[[0,idle],[.40,[-.31,0,.62,0,-.7,-.7,-.82,.82,.16,.3]],[.77,[-.43,0,.75,0,-.84,-.84,-.96,.96,.25,.43]],[1,[.28,0,.22,0,.82,.82,1.02,-1.02,-.24,-.40]]],
  thrust:[
    [0,idle],
    [.22,[.10,-.13,.29,.12,.18,-.22,-.18,.29,-.10,.16]],
    [.58,[-.22,.25,.48,-.52,-.70,-.60,-.52,.99,.09,.39]],
    [.81,[-.29,.31,.56,-.61,-.75,-.95,-.38,1.13,.15,.49]],
    [.95,[.48,-.19,.26,.12,-.46,.86,-.74,-.42,-.32,-.17]],
    [1,[.51,-.25,.24,.24,-.56,1.02,-.78,-.75,-.28,-.52]],
  ],
  drop:[[0,idle],[.30,[-.32,.08,.62,0,-.50,-.50,-.8,.8,.14,.43]],[.385,[-.43,-.13,4.2,.16,-.85,-.85,-1.10,1.10,.22,.60]],[.76,[-.53,-.16,4.4,.18,-1.02,-1.02,-1.18,1.18,.24,.68]],[.91,[.44,.08,2.15,-.08,.37,.37,-.38,.38,-.22,.21]],[1,[.88,0,.06,0,.96,.96,.70,-.70,-.30,-.55]]],
  ultimate:[[0,idle],[.36,[.24,0,.46,0,.61,.61,.66,-.66,-.16,.64]],[.72,[-.27,.04,.88,0,-.72,-.72,-.84,.84,.26,.8]],[1,[-.39,0,1.02,0,-1.06,-1.06,-1.11,1.11,.35,-.6]]],
  ritual:[[0,idle],[.34,[-.32,.20,.72,-.48,-.96,-.48,.95,-.58,-.26,.67]],...sweepL.slice(1)],
  barrage:[[0,[.06,0,.34,0,.2,.2,.25,-.25,-.05,.24]],[.38,[-.30,0,.75,0,-.65,-.65,-.76,.76,.34,.56]],[.79,[-.46,0,.89,0,-.85,-.85,-1.04,1.04,.44,.7]],[1,[.38,0,.46,0,.93,.93,-.58,.58,-.42,-.57]]],
  eruption:[[0,idle],[.40,[.18,.09,.60,0,.56,.56,.88,-.88,-.16,.41]],[.78,[-.57,0,1.43,0,-1.13,-1.13,-1.26,1.26,.43,.85]],[1,[.69,0,.11,0,.98,.98,.88,-.88,-.34,-.64]]],
  defeat:[[0,idle],[.29,[-.32,-.22,.68,.24,-.52,-.42,-.75,.69,-.3,.5]],[1,[-.28,1.27,-.64,.40,.63,.52,.82,-.23,-.18,-.27]]],
}

export function wraithBeat(id:WraithMove,phase:number):Beat {
  if(id==='claws'&&phase===1) return 'return'
  if(id==='ultimate') return (['ultimate','ritual','barrage','eruption'] as const)[phase]??'eruption'
  return id
}

export function wraithPose(beat:Beat,progress:number,recovery=false):Pose {
  const keys=clips[beat]
  if(recovery) {
    // Cloth and claws keep moving after the chest has already started to settle.
    const delay=beat==='eruption'?.33:beat==='drop'?.22:.09
    const t=Math.max(0,(progress-delay)/(1-delay))
    const end=keys[keys.length-1][1]
    const main=blend(end,idle,curve(t))
    const drag=curve(t**1.35)
    const cloth=curve(t**1.65)
    const echo=Math.sin(Math.PI*2*Math.min(t,1))*(1-Math.min(t,1))
    return [main[0],main[1],main[2],main[3],main[4],main[5],
      end[6]*(1-drag),end[7]*(1-drag),end[8]*(1-curve(t**.78)),end[9]*(1-cloth)+echo*.13]
  }
  const t=Math.max(0,Math.min(1,progress))
  // Eyes lead the turn. Limbs and the hanging shroud trail the weight shift.
  const shoulder=sample(keys,t)
  const lag=Math.sin(t*Math.PI)
  const wrists=sample(keys,t-.045*lag)
  return [shoulder[0],shoulder[1],shoulder[2],shoulder[3],shoulder[4],shoulder[5],
    wrists[6],wrists[7],sample(keys,t+.045*lag)[8],sample(keys,t-.11*lag)[9]]
}

function sample(keys:readonly Key[],progress:number):Pose {
  for(let i=1;i<keys.length;i++) {
    const [end,b]=keys[i], [start,a]=keys[i-1]
    if(progress<=end) return blend(a,b,curve((progress-start)/(end-start)))
  }
  return keys[keys.length-1][1]
}

function curve(x:number) {
  const t=Math.min(1,Math.max(0,x))
  return t*t*(3-2*t)
}
function blend(a:Pose,b:Pose,t:number) { return a.map((x,i)=>x+(b[i]-x)*t) as unknown as Pose }

export class WraithRig {
  private readonly bones: (Object3D|undefined)[]
  private readonly prior: Quaternion[]
  private readonly offset=new Quaternion()
  private readonly axes=new Euler()
  private posed=false

  constructor(root:Object3D) {
    // GLTFLoader may strip the dot from names such as UpperArm.L when binding tracks.
    const byName=new Map<string,Object3D>()
    root.traverse(object=>byName.set(object.name.replace(/[._-]/g,''),object))
    this.bones=['Body','Head','UpperArmL','UpperArmR','LowerArmL','LowerArmR','RobeL','RobeR','Mist',
      'BladeL','BladeR','CollarL','CollarR','Crest','Veil','Crown'].map(name=>byName.get(name))
    this.prior=this.bones.map(()=>new Quaternion())
  }

  restore() {
    if(!this.posed) return
    this.bones.forEach((bone,i)=>bone?.quaternion.copy(this.prior[i]))
    this.posed=false
  }

  apply(p:Pose) {
    const [,,,,left,right,openL,openR,head,robe]=p
    this.bones.forEach((bone,i)=>{
      if(!bone) return
      this.prior[i].copy(bone.quaternion)
      switch(i) {
        case 0: this.axes.set(-head*.16,p[3]*.43,robe*.13); break
        case 1: this.axes.set(head,-p[3]*.40,robe*.16); break
        case 2: this.axes.set(left,left*.48,openL); break
        case 3: this.axes.set(right,-right*.48,openR); break
        case 4: this.axes.set(-left*.6,openL*.25,-openL*.43); break
        case 5: this.axes.set(-right*.6,openR*.25,-openR*.43); break
        case 6: this.axes.set(robe*.41,0,robe*.69); break
        case 7: this.axes.set(robe*.34,0,-robe*.69); break
        case 8: this.axes.set(robe*.5,robe*.45,0); break
        case 9: this.axes.set(-.25*left+.13*robe,.13*openL,.20*openL); break
        case 10: this.axes.set(-.25*right+.13*robe,-.13*openR,.20*openR); break
        case 11: this.axes.set(-.16*left,.12*robe,.24*robe); break
        case 12: this.axes.set(-.16*right,-.12*robe,-.24*robe); break
        case 13: this.axes.set(-.21*head+.19*robe,0,.12*robe); break
        case 14: this.axes.set(.28*robe,.15*p[3],.12*robe); break
        case 15: this.axes.set(-.15*head+.09*robe,-.13*p[3],.08*robe); break
      }
      bone.quaternion.multiply(this.offset.setFromEuler(this.axes))
    })
    this.posed=true
  }
}

export type WraithPose=Pose
