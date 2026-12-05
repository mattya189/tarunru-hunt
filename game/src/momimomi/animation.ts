import { AnimationClip, Euler, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack, type KeyframeTrack,type Object3D } from 'three'
import { impacts, moves, type Move } from './config'
import { smooth } from '../math'

type Pose=Move|'idle'|'walk'|'run'|'turn'|'rageIdle'|'roar'|'defeat'|'dissolve'|'form'
const lengths:Record<Pose,number>={...Object.fromEntries(Object.entries(moves).map(([k,v])=>[k,v[1]])),idle:4.5,walk:2,run:1,turn:1,rageIdle:2.25,roar:6.15,defeat:7,dissolve:1.8,form:1.7} as Record<Pose,number>
const tau=Math.PI*2
const envelope=(t:number,a:number,b:number,c:number,d:number)=>smooth((t-a)/(b-a))*smooth((d-t)/(d-c))
const pulse=(t:number,at:number,width:number)=>Math.exp(-(((t-at)/width)**2))
// Articulation channels: spinal pitch/twist, wing extension, arm elevation and sweep, lift, vortex compression.
type Gesture=[number,number,number,number,number,number,number]
const neutral:Gesture=[0,0,0,0,0,0,0]
function gesture(move:Pose,t:number,arm:number):Gesture{
  const env=(a:number,b:number,c:number,d:number)=>envelope(t,a,b,c,d)
  const upper=arm<2,sign=arm%2===0?-1:1
  switch(move){
    case 'walk':case 'run':return [move==='run'?.39:.175,0,-.6,-.35,-.32,.1,0]
    case 'turn':return [.08,.32*Math.sin(t*tau),-.15,.1,.18,0,0]
    case 'roar':{const breath=env(-.03,.88,1.35,2.12),call=env(1.19,2.08,4.85,6.15);return [.28*breath-.24*call,sign*.07*call,.83*call-.28*breath,(upper?.72:.24)*call+.35*breath,.62*breath-.4*call,.47*call,.18*breath]}
    case 'opening':{const gather=env(-.01,.48,1.15,1.86),open=env(1.65,2,3.1,4);return [.25*gather,-.17*gather,open-.45*gather,gather*(upper?.98:.24)+open*.26,gather*1.05-open*.35,1.5*env(.5,1.2,3.2,4),-.15*gather]}
    case 'beam':{const k=t<1.45?0:t<2.50?1:2,s=t-(k?1.45+(k-1)*1.05:0),shot=k?.8:1.2,fold=envelope(s,-.12,.18,.33,.56),aim=envelope(s,.32,.58,shot,shot+.22),kick=pulse(s,shot+.07,.12);return [.32*fold-.38*kick,sign*.12*aim+.16*kick,1.2*kick-.9*fold,fold*.4+aim*(upper?.45:-.32)+(arm===k?.3:0),fold*1.05+aim*(.94-.13*arm)-.4*kick,.28*fold,.42*fold]}
    case 'links':{const pull=env(1.86,2.06,3.5,4.3),point=env(.05,.8,1.87,2.14);return [.18*point-.22*pull,.18*pull,point*.44,point*(upper?.36:-.62)+pull*.25,pull*.94-point*.25,0,-.14*pull]}
    case 'rush':{const spin=env(.75,1.12,2.98,3.8),wind=env(-.04,.52,.78,1.13);return [.18*spin,-.64*wind+.16*spin,wind*.25-spin*.7,spin*.40,-.65*spin,.19*spin,.3*spin]}
    case 'hide':{const mask=env(-.01,.38,5.9,6.3),burst=env(5.95,6.02,6.45,7.9);return [.25*mask-.3*burst,.26*mask,burst-.72*mask,mask*(upper?.68:.05)+burst*(upper?.98:-.55),mask*1.35-.25*burst,.3*burst,.18*mask]}
    case 'cutter':{const draw=env(-.04,.3,.62,.8),cut=env(.59,.78,.85,1.5);return [-.18*draw+.22*cut,.38*(draw-cut),.45*cut,upper?.51*draw-.14*cut:-.16*cut,upper?1.24*cut-.63*draw:.24*cut,0,.15*cut]}
    case 'hands':{const lift=env(.25,.63,1.65,2.6),beat=pulse(t,.7+.45*(arm%3),.14);return [.16-.3*lift,.18*sign*beat,-.26*lift,upper?.2*beat:-.68+.98*lift-.48*beat,.5*lift,.23*lift,.11*beat]}
    case 'hunt':{const pull=env(.46,.96,3.68,4.6),cross=env(3.2,3.7,3.82,4.56);return [.17*pull,.2*Math.sin(t*2)*pull,.4*pull,pull*(.32*Math.sin(t*2+arm)+.2),pull*(.47+.19*Math.cos(t*2+arm))+.6*cross,.22*pull,0]}
    case 'autumn':{const up=env(.25,1.2,2.78,5.8),slam=env(2.68,2.84,3.44,5.2);return [-.3*up+.64*slam,.17*slam,.98*up,.99*up-1.55*slam,.32*up,2.5*up,.35*slam]}
    case 'combo':{let pitch=0,twist=0,sw=0,lift=0,sink=0
      impacts.forEach((at,i)=>{const active=i===6?arm>=2:arm===i%4,side=i%2?-1:1;const ready=pulse(t,at-(i<4?.14:.29),i<4?.11:.18),strike=pulse(t,at,.11+(i>3?.07:0));twist+=side*(.26*ready-.49*strike);pitch+=.15*strike;sw+=(active?1:.15)*(-.5*ready+1.45*strike);lift+=(active?1:.14)*(.72*ready-(i===2?-.65:.59)*strike);if(i===6)sink=.68*strike})
      return [pitch+.33*sink,twist,.28*sw,lift,sw+.13,-sink*.48,sink]}
    case 'summon':case 'form':{const s=move==='form'?t+3.5:t,spread=envelope(s,.7,1.75,4.9,5.2),point=envelope(s,1.65,2.3,3.6,4.75);return [.38*(1-spread)-.15*spread,sign*.12*point,1.12*spread,(upper?.65:-.3)*spread+.28*point,point*(upper?.55:.2),.44*spread,.85*envelope(s,.55,1.2,2.2,3.5)]}
    case 'rage':{const fold=env(.25,.92,1.95,2.56),burst=env(2.23,2.57,3.4,4);return [.4*fold-.38*burst,.16*Math.sin(24*t)*fold,burst-fold,fold*.72+burst*.5,1.3*fold-.65*burst,.36*burst,.66*fold]}
    case 'stagger':case 'dissolve':case 'defeat':{const death=move==='defeat',s=t/lengths[move],down=death?smooth((t-1.38)/1.05):env(-.05,.32,lengths[move]*.6,lengths[move]);return [-.54*pulse(s,.16,.11)+down*.60,.35*Math.sin(10*s)*down,-.88*down,(upper?-.93:-.58)*down+.36*Math.sin(15*s+arm)*down,.52*down,-.62*down,.86*down]}
    default:return neutral
  }
}
export function autumnClips(root:Object3D){
  const clips:AnimationClip[]=[]
  for(const [motion,len] of Object.entries(lengths) as [Pose,number][]){
    const count=Math.ceil(len*24),times=Array.from({length:count+1},(_,i)=>i*len/count),tracks:KeyframeTrack[]=[]
    const loop=['idle','walk','run','rageIdle','turn'].includes(motion)
    const cycle=loop?len:4.5
    root.traverse(b=>{
      if(b.type!=='Bone')return
      const match=b.name.match(/^(Wing|Crown|UpperArm|LowerArm)([RL])(\d)$/)
      const kind=match?.[1]??b.name,side=match?.[2]==='R'?-1:1,index=Number(match?.[3]??1)
      const arm=(kind==='LowerArm'?2:0)+(side<0?0:1),q=new Quaternion(),e=new Euler()
      const rotations:number[]=[],positions:number[]=[],scales:number[]=[]
      for(const t of times){
        const lag=(index-1)*(kind==='Crown'?.053:.025),s=Math.max(0,t-lag)
        const [pitch,twist,wing,lift,sweep,h,crush]=gesture(motion,s,arm),phase=t*tau/cycle
        const wave=Math.sin(phase+arm*1.37-lag*8),hot=motion==='rageIdle'?Math.sin(phase*5+arm)*.065:0
        let x=0,y=0,z=0
        if(kind==='Root'){positions.push(b.position.x,b.position.y+h/.65+.13*Math.sin(phase),b.position.z)}
        if(kind==='Trunk'){x=pitch*.45;y=twist*.35;z=.022*wave}
        if(kind==='Thorax'){x=pitch*.55+.034*wave;y=twist*.65;z=hot}
        if(kind==='Neck'||kind==='Head'){x=-pitch*.29+.05*wave;y=.07*Math.sin(phase+1);z=hot+(motion==='hide'?.21:0)}
        if(kind.startsWith('Vortex')){const i=kind.endsWith('Upper')?0:kind.endsWith('Middle')?1:2;y=phase*(i?1:2);x=-pitch*(.38+i*.14)+wave*.06;scales.push(1+crush*.26,1-crush*.22,1+crush*.26)}
        if(match){const rootJoint=index===1,weight=rootJoint?1:.28/index
          if(kind.endsWith('Arm')){z=side*(lift+.10*wave+hot)*weight;y=-side*(sweep+.13*Math.sin(phase*(arm%2+1)+arm))*weight;x=.13*wave/index+.14*sweep/index}
          if(kind==='Wing'){z=side*(.48*wing+.105*wave)*weight;y=-side*(.52*wing+.08*Math.cos(phase-lag*12))*weight;x=-pitch*.16/index}
          if(kind==='Crown'){z=side*(.11*wave+.14*pitch+.09*wing)/index;y=-twist*.21/index;x=-pitch*.18/index}
        }
        q.setFromEuler(e.set(x,y,z,'YXZ'));rotations.push(q.x,q.y,q.z,q.w)
      }
      tracks.push(new QuaternionKeyframeTrack(b.name+'.quaternion',times,rotations))
      if(positions.length)tracks.push(new VectorKeyframeTrack(b.name+'.position',times,positions))
      if(scales.length)tracks.push(new VectorKeyframeTrack(b.name+'.scale',times,scales))
    })
    clips.push(new AnimationClip(motion,len,tracks))
  }
  return clips
}
