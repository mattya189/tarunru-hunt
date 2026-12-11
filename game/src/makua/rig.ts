import { AnimationClip, Euler, MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import type { Move } from './config'

type Joint = 'root'|'face'|'leftWing'|'rightWing'|'body'|'pelvis'|'spine'|'tail'|'leftHip'|'rightHip'|'leftKnee'|'rightKnee'|'leftFoot'|'rightFoot'|'leftShoulder'|'rightShoulder'|'leftElbow'|'rightElbow'|'leftWrist'|'rightWrist'
type Transform = {p:Vector3;q:Quaternion;s:Vector3}
type Motion = Move|'idle'|'walk'|'run'|'turn'|'hit'|'stagger'|'defeat'
export type MakuaPose = {altered?:boolean;motion:Motion;t:number;age:number;demon:number;lift:number;heading?:number;phase?:number;turn?:number}
const names:Record<Joint,string>={root:'InversionDemon',face:'InversionPivot',leftWing:'FlipperL',rightWing:'FlipperR',body:'DemonBody',
  pelvis:'GrowPelvis',spine:'GrowSpine',tail:'Tail',leftHip:'HipL',rightHip:'HipR',leftKnee:'KneeL',rightKnee:'KneeR',
  leftFoot:'AnkleL',rightFoot:'AnkleR',leftShoulder:'ShoulderL',rightShoulder:'ShoulderR',leftElbow:'ElbowL',rightElbow:'ElbowR',leftWrist:'WristL',rightWrist:'WristR'}
const q=new Quaternion(), e=new Euler(), v=new Vector3()
const clamp=MathUtils.clamp
const smooth=(x:number)=>{x=clamp(x,0,1);return x*x*(3-2*x)}
const snap=(x:number)=>{x=clamp(x,0,1);return 1-(1-x)**3}
const key=(t:number,...keys:[number,number][])=>{
  for(let i=1;i<keys.length;i++)if(t<keys[i][0]){
    const [a,x]=keys[i-1], [b,y]=keys[i]
    const k=Math.abs(y-x)>1&&b-a<.28?snap((t-a)/(b-a)):smooth((t-a)/(b-a))
    return MathUtils.lerp(x,y,k)
  }
  return keys.at(-1)![1]
}
const save=(n:Object3D):Transform=>({p:n.position.clone(),q:n.quaternion.clone(),s:n.scale.clone()})

export class MakuaRig {
  private readonly joints:Record<Joint,Object3D>
  private readonly base=new Map<Object3D,Transform>()
  private readonly penguin=new Map<Object3D,Transform>()
  private readonly demon=new Map<Object3D,Transform>()
  private flip:(time:number)=>void
  private idle:(time:number)=>void
  private flap:(time:number)=>void
  constructor(asset:Object3D,clips:AnimationClip[]){
    const find=(name:string)=>{
      const node=asset.getObjectByName(name)
      if(!node)throw new Error('マクアの関節が見つからない · '+name)
      return node
    }
    this.joints=Object.fromEntries(Object.entries(names).map(([key,name])=>[key,find(name)])) as Record<Joint,Object3D>
    const sample=(name:string)=>{
      const clip=AnimationClip.findByName(clips,name)
      if(!clip)throw new Error('マクアのクリップが見つからない · '+name)
      const tracks=clip.tracks.map(track=>{
        const dot=track.name.lastIndexOf('.')
        const n=find(track.name.slice(0,dot))
        const property=track.name.slice(dot+1) as 'position'|'quaternion'|'scale'
        if(!this.base.has(n))this.base.set(n,save(n))
        const interp=(track as typeof track & {createInterpolant:()=>{evaluate:(t:number)=>ArrayLike<number>}}).createInterpolant()
        return (t:number)=>{const a=interp.evaluate(t);if(property==='quaternion')n.quaternion.set(a[0],a[1],a[2],a[3]);else n[property].set(a[0],a[1],a[2])}
      })
      return (t:number)=>{for(const track of tracks)track(clamp(t,0,clip.duration))}
    }
    Object.values(this.joints).forEach(n=>this.base.set(n,save(n)))
    this.flip=sample('PenguinToDemon');this.idle=sample('DemonIdle');this.flap=sample('Flap')
    this.flip(0);this.base.forEach((_,n)=>this.penguin.set(n,save(n)))
    this.flip(3.22);this.base.forEach((_,n)=>this.demon.set(n,save(n)))
    this.restore(this.penguin)
  }
  private restore(pose:Map<Object3D,Transform>){
    for(const [n,a] of pose){n.position.copy(a.p);n.quaternion.copy(a.q);n.scale.copy(a.s)}
  }
  private rotate(j:Joint,x=0,y=0,z=0){
    this.joints[j].quaternion.multiply(q.setFromEuler(e.set(x,y,z,'YXZ')))
  }
  /** Face and shoulders sit beside the spine in the source rig. Carry them through its pivot. */
  private torso(x:number,y:number,z:number){
    const origin=this.joints.spine.position
    const rotation=new Quaternion().setFromEuler(e.set(x,y,z,'YXZ'))
    for(const j of ['face','leftShoulder','rightShoulder'] as const){
      const node=this.joints[j]
      node.position.sub(origin).applyQuaternion(rotation).add(origin)
      node.quaternion.premultiply(rotation)
    }
    this.joints.spine.quaternion.premultiply(rotation)
  }
  private legs(left:number,right:number,kneeL:number,kneeR:number,y:number){
    for(const [h,k,f,a,b] of [
      ['leftHip','leftKnee','leftFoot',left,kneeL],['rightHip','rightKnee','rightFoot',right,kneeR],
    ] as const){this.rotate(h,a);this.rotate(k,b);this.rotate(f,-(a+b)*.78)}
    for(const j of ['leftHip','rightHip','pelvis','spine','leftShoulder','rightShoulder','face'] as const)this.joints[j].position.y+=y
  }
  private arms(left:number,right:number,open:number,fold:number,twist=0){
    this.rotate('leftShoulder',left,twist,-open);this.rotate('rightShoulder',right,-twist,open)
    this.rotate('leftElbow',fold*.94,-twist*.4,.05*open);this.rotate('rightElbow',fold,twist*.4,-.05*open)
    this.rotate('leftWrist',-fold*.31,.12*twist,.11*open);this.rotate('rightWrist',-fold*.28,-.15*twist,-.1*open)
  }
  pose(p:MakuaPose){
    const {motion,t,age}=p
    const demon=p.demon>.5
    if(motion==='flip'||motion==='shrink'){
      this.restore(this.base)
      const flipT=motion==='flip'?t:key(t,[0,3.22],[.33,2.83],[.79,2.25],[1.46,1.07],[1.74,.85],[2.17,0],[2.5,0])
      this.flip(flipT)
      if(motion==='flip'){
        this.rotate('root',.029*Math.sin(t*46)*(1-smooth(t/.37)))
        this.rotate('tail',0,.16*Math.sin(t*16)*smooth((t-.91)/.6))
        this.rotate('face',.056*Math.sin(t*35)*smooth((t-2.43)/.21)*(1-smooth((t-2.87)/.35)))
      }else{
        const fold=key(t,[0,0],[.44,.33],[.84,.17],[1.6,0],[2.15,0],[2.34,-.25],[2.5,-.19])
        this.rotate('root',fold,0,.032*Math.sin(t*30)*(1-t/2.5))
      }
      return
    }
    this.restore(demon?this.demon:this.penguin)
    const wind=Math.sin(age*3.9), beat=Math.sin(age*18)
    if(!demon){
      let pitch=0,roll=0,wing=.055*Math.sin(age*3.7), bob=0, head=.055*Math.sin(age*2.8), stretch=1, twist=0
      switch(motion){
        case 'walk': case 'run': {
          const run=motion==='run', cycle=age*Math.PI*2/(run?.50:.8)
          pitch=run?.28:.07;roll=Math.sin(cycle)*(run?.13:.20);bob=Math.abs(Math.sin(cycle))*.065
          wing=run?.29:.21; twist=Math.sin(cycle+.25)*.085;head*=-.3;break
        }
        case 'peck':pitch=key(t,[0,0],[.15,-.10],[.34,-.27],[.40,.78],[.45,.66],[.60,-.09],[.95,0]);wing=.36*Math.sin(Math.PI*clamp(t/.95,0,1));bob=-.12*Math.max(0,pitch);break
        case 'beam':pitch=key(t,[0,0],[.3,-.24],[.8,-.30],[.91,.32],[2.18,.30],[2.36,-.21],[2.8,0]);wing=.25+.035*beat;head=.04*Math.sin(t*15);break
        case 'snow':pitch=key(t,[0,0],[.4,-.43],[.96,-.31],[1.1,.34],[2.1,.28],[2.48,.10],[2.9,0]);stretch=1+key(t,[0,0],[.89,.1],[1.11,.07],[2.18,0]);wing=key(t,[0,0],[.8,.30],[1.1,1.01],[2.25,.8],[2.9,0]);roll=.095*Math.sin(t*12)*smooth((t-1)/.25)*(1-smooth((t-2.3)/.6));break
        case 'flash': case 'tide': {
          const sea=motion==='tide', release=sea?2.44:1.82, end=sea?4.4:3.6
          pitch=key(t,[0,0],[.35,.27],[.65,.22],[1.26,-.32],[release-.08,-.39],[release+.1,.67],[end-.22,.27],[end,0])
          const flapPhase=t<1.35||t>release+.38
          if(flapPhase)this.flap((age*2.25)% .75)
          wing=flapPhase?.19+.16*beat:sea?.83:.62;twist=sea?0:key(t,[0,0],[1.35,0],[1.72,-.55],[1.92,.42],[2.36,0])
          roll=sea?.04*beat:.15*twist;break
        }
        case 'hubris':pitch=key(t,[0,0],[.3,-.115],[.62,-.28],[.93,-.24],[1.21,-.27],[1.5,0]);wing=key(t,[0,0],[.55,.55],[1.18,.34],[1.37,1.05],[1.5,.13]);roll=.10*Math.sin(t*14)*Math.sin(Math.PI*t/1.5);break
        case 'slide':pitch=key(t,[0,0],[.28,.46],[.58,1.26],[1.38,1.24],[1.67,.55],[2.1,0]);bob=key(t,[0,0],[.39,.23],[.6,-.42],[1.39,-.42],[2.1,0]);wing=key(t,[0,0],[.55,.3],[1.42,.3],[1.56,1.0],[2.1,0]);break
        case 'taunt':wing=key(t,[0,0],[.6,.83],[1,.48],[2.2,.42],[2.7,0]);pitch=(p.phase??0)>0?key(p.phase!,[0,-.18],[.20,.79],[.27,.64],[.54,0]):key(t,[0,0],[.7,-.18],[2,-.16],[2.7,0]);bob=t>2.2&&(p.phase??0)===0?.07*Math.abs(Math.sin(t*41)):0;roll=.16*Math.sin(t*19)*smooth((t-2.2)/.10);break
        case 'fatigue':pitch=-.19+.07*wind;wing=-.18-.05*wind;roll=.12*Math.sin(age*3.9);bob=-.23;head=.095*wind;break
        case 'hit':pitch=key(t,[0,0],[.08,-.23],[.22,.05],[.30,0]);wing=.28*Math.sin(Math.PI*clamp(t/.3,0,1));bob=.08*wing;break
        case 'stagger':pitch=key(t,[0,0],[.21,-.80],[.47,-.46],[.75,.08],[.97,0]);wing=.35+.26*beat;bob=-.24*Math.sin(Math.PI*clamp(t/.97,0,1));break
        case 'defeat':pitch=key(t,[0,0],[.24,-.53],[.54,.35],[.92,.67],[1.65,.69]);roll=key(t,[0,0],[.38,.28],[.97,1.09],[1.65,1.06]);bob=key(t,[0,0],[.37,.12],[.95,-.52]);wing=.6*Math.exp(-2*t)*Math.sin(t*23);break
        case 'turn':twist=(p.turn??0)*.18;roll=.085*wind;break
        default:roll=.041*wind;pitch=.035*Math.sin(age*2.64);stretch=1+.012*wind
      }
      if(p.altered && motion==='beam'){
        const feint=key(t,[0,0],[2.12,0],[2.64,1],[2.98,.64],[3.26,0])
        twist+=.38*feint;head-=.41*feint;wing+=.57*feint
      }
      if(p.altered && motion==='fatigue'){
        const expose=key(t,[0,0],[.9,1],[2.85,1],[3.25,0])
        pitch-=.29*expose;wing+=.78*expose;roll+=.13*expose
      }
      this.rotate('root',pitch,twist,roll);this.joints.root.position.y+=bob
      this.rotate('face',head,0,-roll*.45)
      this.joints.face.scale.multiply(v.set(1+(stretch-1)*.6,stretch,stretch))
      this.rotate('leftWing',-.32*pitch,twist*.5,-wing*(motion==='taunt'?1:.94))
      this.rotate('rightWing',-.40*pitch,-twist*.35,wing*(motion==='taunt'?.34:1))
      return
    }
    this.idle(age%3.2)
    let pitch=.10,twist=(p.turn??0)*.24,bank=.029*wind, L=.10,R=.14,wide=.12,fold=-.12
    let hipL=0,hipR=0,kneeL=0,kneeR=0,crouch=0
    switch(motion){
      case 'walk': case 'run': {
        const run=motion==='run', stride=Math.sin(age*Math.PI*2/(run?.55:.85)), lift=Math.cos(age*Math.PI*2/(run?.55:.85))
        pitch=run?.48:.19;hipL=stride*(run?.83:.56);hipR=-hipL;kneeL=Math.max(0,lift)*.93;kneeR=Math.max(0,-lift)*.93
        L=run?.65-hipL*.18:-hipL*.68;R=run?.77-hipR*.18:-hipR*.68;fold=-.31;bank=.065*stride;crouch=-.12+.06*Math.abs(stride);break
      }
      case 'spikes':
        L=key(t,[0,0],[.3,-.63],[.65,-1.71],[1.19,-2.06],[1.3,.24],[1.55,-.21],[2.11,-1.53],[2.3,.34],[2.5,0])
        R=key(t,[0,0],[1.02,0],[1.18,-1.39],[1.68,-1.93],[1.8,.25],[2.1,-1.52],[2.3,.34],[2.5,0]);pitch=.14+.24*Math.max(0,L,R);wide=.33;fold=-.28;break
      case 'verdict':
        crouch=key(t,[0,0],[.43,-.39],[1.15,.02],[5.9,.02],[6.22,-.45],[6.63,-.51],[8,0])
        hipL=crouch*1.19;hipR=crouch*.95;kneeL=-crouch*2.26;kneeR=-crouch*1.92
        pitch=key(t,[0,.12],[.42,.54],[1.22,-.12],[2.4,.26],[4.52,-.30],[5.07,.43],[6,.58],[6.32,.73],[6.81,.48],[8,.09])
        L=key(t,[0,.12],[.4,.41],[1.19,-.44],[2.5,.33],[3.15,-2.32],[4.50,-2.78],[5.06,-.68],[6.38,-.36],[8,0])
        R=key(t,[0,.14],[.4,.47],[1.22,-.54],[2.06,-1.17],[2.32,-1.53],[2.9,-1.32],[3.34,-2.51],[4.5,-2.73],[5.06,-.72],[6.33,-1.07],[8,.10])
        wide=key(t,[0,.15],[1.12,1.03],[2.11,.15],[3.5,.49],[4.5,.33],[5.5,.87],[6.35,.24],[8,.12]);fold=-.43;break
      case 'dragon':L=R=key(t,[0,0],[.22,-1.12],[.55,-.92],[1.38,-.91],[1.82,-.51],[2.4,0]);fold=-.78;wide=-.32;pitch=.22;break
      case 'mirror':
        R=key(t,[0,0],[.28,-1.38],[.59,-.92],[1.85,.61],[2.04,.91],[2.19,-1.07],[2.48,-.63],[3.5,0])
        L=key(t,[0,0],[.3,.28],[1.86,.89],[2.26,.65],[3.5,0]);fold=-.52;wide=.4
        pitch=key(t,[0,.1],[.34,.27],[1.85,.60],[2.16,.34],[2.63,.50],[3.5,.08]);twist=.45*Math.sin(t*4.4);break
      case 'shatter':
        R=key(t,[0,0],[.31,.52],[.78,1.13],[1.04,1.24],[1.2,-1.44],[1.43,-.86],[2.5,0])
        L=key(t,[0,0],[.48,-.54],[1.03,-.35],[1.2,.62],[2.5,0]);pitch=.22+.23*Math.sin(t*2.1);twist=key(t,[0,0],[.8,.45],[1.21,-.51],[2.5,0]);fold=-.45;break
      case 'claws':
        R=key(t,[0,.1],[.56,.84],[.69,.88],[.81,-.67],[1,-.51],[1.47,.56],[2.3,.07])
        L=key(t,[0,0],[.73,.28],[1.21,.82],[1.37,-.74],[1.64,-.45],[2.3,0])
        twist=key(t,[0,0],[.62,.64],[.82,-.68],[1.22,.78],[1.43,-.69],[2.3,0]);wide=.59;fold=-.22
        hipL=-.49*Math.sin(Math.PI*clamp(t/1.78,0,1));hipR=-hipL*.70;kneeL=.39*Math.abs(hipL);kneeR=.34*Math.abs(hipR);pitch=.17+.14*Math.abs(twist);break
      case 'frenzy':
        if(p.phase===0){wide=1.14;L=R=-.42;fold=-.62;pitch=key(t,[0,.11],[.58,-.29],[1.3,.58])}
        else if(p.phase===7||p.phase===8){
          L=R=p.phase===7?-1.10:-1.59;wide=p.phase===7?-.26:.19;fold=p.phase===7?-.89:-.23
          crouch=-.25;hipL=-.32;hipR=-.41;kneeL=.56;kneeR=.61;pitch=p.phase===7?.16:-.19
        }else if((p.phase??0)%2){pitch=.77;L=.84;R=1.05;wide=.25;hipL=.13;hipR=-.34;kneeR=.62;fold=-.24}
        else{pitch=.5;L=.14;R=-.37;wide=.62;crouch=-.38;hipL=-.57;hipR=-.39;kneeL=.91;kneeR=.79;fold=-.61}
        break
      case 'hit':pitch=.12+key(t,[0,0],[.07,-.24],[.15,-.07],[.3,0]);L=.28*Math.sin(t*16);R=.29*Math.sin((t-.035)*16);fold=-.27;break
      case 'stagger':crouch=-.44*Math.sin(Math.PI*clamp(t/1.15,0,1));pitch=.38*Math.sin(Math.PI*clamp(t/1.15,0,1));hipL=crouch*1.9;hipR=crouch*.56;kneeL=-crouch*2.55;kneeR=-crouch*1.9;R=-1.2*Math.sin(Math.PI*clamp(t/1.15,0,1));fold=-.75;break
      case 'defeat':pitch=key(t,[0,.15],[.30,-.12],[.7,.81],[1.19,1.33],[1.65,1.37]);crouch=key(t,[0,0],[.58,-.46],[1.25,-.88]);hipL=-.49;hipR=-.20;kneeL=.58;kneeR=.16;L=-.63;R=-.32;wide=.78;bank=.28*smooth(t/1.2);break
    }
    if(p.altered && motion==='spikes'){
      const point=key(t,[0,0],[.62,1],[1.3,.66],[1.8,-.45],[2.3,.3],[2.5,0])
      twist+=.5*point;R-=.74*point;fold-=.24*point;bank+=.14*point
    }
    this.rotate('root',0,p.heading??0,bank*.4)
    this.legs(hipL,hipR,kneeL,kneeR,crouch)
    this.torso(pitch,twist,bank)
    this.arms(L,R,wide,fold,twist*.43)
    this.rotate('tail',-.25*pitch,.20*Math.sin(age*4.9)-bank,0)
    this.rotate('face',.025*wind,-twist*.29,-bank*.25)
    this.rotate('leftWrist',.045*Math.sin(age*12));this.rotate('rightWrist',.04*Math.sin(age*12+1.6))
  }
}
