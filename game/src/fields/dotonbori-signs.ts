import {
  AnimationClip, BoxGeometry, BufferGeometry, CylinderGeometry, Group, InterpolateDiscrete, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, QuaternionKeyframeTrack, Euler, Quaternion,
  SphereGeometry, TubeGeometry, CatmullRomCurve3, Vector3, VectorKeyframeTrack, Float32BufferAttribute,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasOf, colorTexture } from './dotonbori-surfaces'

export interface StoreSign {
  name: string
  subtitle: string
  background: string
  ink: string
}

export const stores: readonly StoreSign[] = [
  { name:'難波かに座', subtitle:'炭火焼き · CRAB & GRILL', background:'#a81919', ink:'#fff2c6' },
  { name:'たこ八景', subtitle:'焼きたて · TAKOYAKI', background:'#18294d', ink:'#ffdd77' },
  { name:'浪速横丁', subtitle:'大阪名物 · NAMBA YOKOCHO', background:'#d4481e', ink:'#fff9d9' },
  { name:'とんぼりシネマ', subtitle:'CINEMA · DOTONBORI', background:'#272d35', ink:'#f4e4ac' },
  { name:'串かつ　錦', subtitle:'二度づけお断り', background:'#f1ba42', ink:'#502020' },
  { name:'道頓堀商店', subtitle:'おみやげ · OSAKA MARKET', background:'#27746a', ink:'#f0ebcc' },
  { name:'中華そば　水都', subtitle:'自家製麺 · RAMEN', background:'#a12c42', ink:'#fce6c0' },
  { name:'喫茶　浮橋', subtitle:'珈琲 · COFFEE & TOAST', background:'#433831', ink:'#fce1b1' },
  { name:'千日前劇場', subtitle:'NAMBA THEATRE', background:'#353069', ink:'#fff1bb' },
  { name:'お好み焼き　赤鉄', subtitle:'鉄板焼 · OKONOMIYAKI', background:'#ede3c7', ink:'#8d271e' },
  { name:'戎橋', subtitle:'EBISU BRIDGE', background:'#3a474e', ink:'#ecdaba' },
]

function signText(ctx: CanvasRenderingContext2D, label: string, x: number, y: number, size: number, width: number, ink: string) {
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `900 ${size}px "Hiragino Kaku Gothic ProN", "Noto Sans CJK JP", sans-serif`
  ctx.fillText(label,x,y,width)
}

function drawStore(ctx: CanvasRenderingContext2D, store: StoreSign, x: number, y: number) {
  ctx.save()
  ctx.translate(x,y)
  const gradient = ctx.createLinearGradient(0,0,256,96)
  gradient.addColorStop(0,store.background)
  gradient.addColorStop(.76,store.background)
  gradient.addColorStop(1,store.ink)
  ctx.fillStyle = gradient
  ctx.fillRect(0,0,256,96)
  ctx.strokeStyle = store.ink
  ctx.lineWidth = 2
  ctx.strokeRect(6,6,244,84)
  ctx.fillStyle = store.ink
  ctx.fillRect(15,62,226,1)
  signText(ctx,store.name,128,38,32,222,store.ink)
  signText(ctx,store.subtitle,128,75,12,216,store.ink)
  ctx.restore()
}

export function createShopAtlas() {
  const ctx = canvasOf(1024,512)
  stores.forEach((store,index)=>drawStore(ctx,store,(index%4)*256,Math.floor(index/4)*128))
  const material = new MeshBasicMaterial({ map:colorTexture(ctx) })
  return {
    material,
    region(index:number) {
      const column=index%4, row=Math.floor(index/4)
      return [(column*256+1)/1024,1-(row*128+95)/512,(column*256+255)/1024,1-(row*128+1)/512] as const
    },
  }
}

export function electronicAds(root: Group, x: number, y: number, z: number, width: number, height: number, side: number, portable: boolean) {
  const ctx = canvasOf(1024,512)
  const artworks = [
    ['#11688b','#85ded0','#f5f3cc','水都 大阪','DOTONBORI · NAMBA'],
    ['#6a267f','#ee5780','#fff7d7','浪速キネマ','NAMBA CINEMA'],
    ['#8d221b','#ef7d26','#fff0b8','粉もん日和','OSAKA STREET FOOD'],
    ['#152c62','#5b68bf','#f4dea7','とんぼり','RIVER WALK'],
  ]
  artworks.forEach(([base,accent,ink,label,subtitle],index)=>{
    const startX=index%2*512, startY=Math.floor(index/2)*256
    ctx.save()
    ctx.translate(startX,startY)
    ctx.beginPath(); ctx.rect(0,0,512,256); ctx.clip()
    const gradient=ctx.createLinearGradient(0,0,512,256)
    gradient.addColorStop(0,base); gradient.addColorStop(1,accent)
    ctx.fillStyle=gradient; ctx.fillRect(0,0,512,256)
    ctx.strokeStyle=ink; ctx.lineWidth=2
    for(let ring=1; ring<=9; ring++) {
      ctx.globalAlpha=.18
      ctx.beginPath(); ctx.arc(430,128,ring*18,0,Math.PI*2); ctx.stroke()
    }
    ctx.globalAlpha=1
    ctx.strokeRect(13,13,486,230)
    ctx.fillStyle=base; ctx.fillRect(56,61,400,137)
    signText(ctx,label,256,120,69,374,ink)
    signText(ctx,subtitle,256,172,19,345,ink)
    ctx.fillStyle='rgba(13,20,29,.18)'
    for(let row=0; row<256; row+=3) ctx.fillRect(0,row,512,1)
    ctx.restore()
  })
  const map = colorTexture(ctx)
  if (portable) {
    const tracks=artworks.map((_,frame)=>{
      const plane=new PlaneGeometry(width,height)
      const u=frame%2*.5, v=(1-Math.floor(frame/2))*.5
      makeSignUV(plane,u+.001,v+.002,u+.499,v+.498)
      const node=new Mesh(plane,new MeshBasicMaterial({map}))
      node.name=`LED_${side}_${frame}`
      node.position.set(x,y,z)
      node.rotation.y=side===1?Math.PI:0
      const first=side===1?2:0
      if(frame!==first) node.scale.setScalar(0)
      root.add(node)
      const values=[]
      for(let i=0;i<=artworks.length;i++) {
        const scale=(i+first)%artworks.length===frame?1:0
        values.push(scale,scale,scale)
      }
      return new VectorKeyframeTrack(`${node.name}.scale`,[0,4,8,12,16],values,InterpolateDiscrete)
    })
    root.animations.push(new AnimationClip(side===1?'南岸の電子広告':'北岸の電子広告',16,tracks))
    return () => {}
  }
  map.repeat.set(.498,.496)
  const screen = new Mesh(new PlaneGeometry(width,height),new MeshBasicMaterial({ map }))
  screen.name = '電子広告'
  screen.position.set(x,y,z)
  screen.rotation.y = side===1 ? Math.PI : 0
  root.add(screen)
  return (time: number) => {
    const frame=Math.floor(time/4)%artworks.length
    map.offset.set(.001 + frame%2*.5,.002+(1-Math.floor(frame/2))*.5)
  }
}

const shell = () => new MeshStandardMaterial({color:0xc93117, roughness:.33, metalness:.13})
const coral = () => new MeshStandardMaterial({color:0xf47e47, roughness:.48})
const dark = () => new MeshStandardMaterial({color:0x172337, roughness:.4})
const white = () => new MeshStandardMaterial({color:0xffdcaa,roughness:.41})

function ellipsoid(x:number,y:number,z:number,w:number,h:number,d:number, angle=0) {
  return new SphereGeometry(1,16,10).scale(w,h,d).rotateZ(angle).translate(x,y,z)
}

function segment(a:Vector3,b:Vector3,start:number,end:number) {
  const delta = b.clone().sub(a)
  const center = a.clone().lerp(b,.5)
  const rotation = new Quaternion().setFromUnitVectors(new Vector3(0,1,0),delta.clone().normalize())
  return new CylinderGeometry(end,start,delta.length(),9).applyQuaternion(rotation).translate(center.x,center.y,center.z)
}

function attachedMesh(root:Group, geometries:BufferGeometry[], material:MeshStandardMaterial) {
  const mesh = new Mesh(mergeGeometries(geometries),material)
  mesh.castShadow = true
  root.add(mesh)
  for (const geometry of geometries) geometry.dispose()
}

function mount(root:Group, name:string, x:number,y:number,z:number,side:number) {
  const sign = new Group()
  sign.name = name
  sign.position.set(x,y,z)
  sign.rotation.y = side===1 ? Math.PI : 0
  root.add(sign)
  return sign
}

interface Joint {
  node: Group
  axis: 'x' | 'y' | 'z'
  amplitude: number
  phase: number
  speed: number
}

export function buildSculptureSigns(root:Group, z:number, portable:boolean) {
  const red=shell(), orange=coral(), navy=dark(), cream=white()
  const joints: Joint[]=[]
  function hinge(parent:Group,name:string,x:number,y:number,depth:number,axis:Joint['axis'],amplitude:number,phase:number,speed=1) {
    const node = new Group()
    node.name=name
    node.position.set(x,y,depth)
    parent.add(node)
    joints.push({node,axis,amplitude,phase,speed})
    return node
  }
  const crab=mount(root,'巨大カニ看板',-12.5,7.35,-z,-1)
  crab.scale.setScalar(1.24)
  attachedMesh(crab,[new BoxGeometry(2.1,.36,1.15).translate(0,-.12,-.74)],navy)
  attachedMesh(crab,[ellipsoid(0,0,0,1.66,1.02,.72)],red)
  const belly:BufferGeometry[]=[ellipsoid(0,-.25,.47,1.38,.56,.40)]
  const eyes=[]
  const pupils=[]
  for (const side of [-1,1]) {
    eyes.push(ellipsoid(side*.60,.97,.39,.26,.31,.22))
    pupils.push(ellipsoid(side*.60,.99,.58,.11,.16,.09))
    belly.push(segment(new Vector3(side*.51,.57,.28),new Vector3(side*.60,.91,.39),.13,.18))
    for (let index=0; index<4; index++) {
      const leg=hinge(crab,`CrabLeg_${side}_${index}`,side*(1-index*.07),-.24-index*.13,-.11-index*.11,'z',.13,index*.62+side)
      const bend=new Vector3(side*(.76+index*.105),.12-index*.16,.04)
      const knee=new Vector3(side*(1.5+index*.12),-.18-index*.22,.13)
      const tip=new Vector3(side*(1.9+index*.11),-.73-index*.26,.10)
      attachedMesh(leg,[ellipsoid(bend.x,bend.y,bend.z,.22,.23,.22),
        segment(new Vector3(),bend,.20,.23),segment(bend,knee,.23,.15),segment(knee,tip,.15,.033)],red)
    }
    const claw=hinge(crab,`CrabClaw_${side}`,side*1.08,.25,.12,'z',side*.29,side*.4)
    const wrist=new Vector3(side*.98,.87,.20)
    attachedMesh(claw,[segment(new Vector3(),wrist,.25,.34),ellipsoid(side*1.22,1.15,.23,.43,.49,.27,side*-.38),
      ellipsoid(side*1.06,1.52,.24,.21,.46,.19,side*-.55)],red)
    const pincer=hinge(claw,`CrabPincer_${side}`,side*1.42,1.20,.23,'z',side*.30,1.47+side*.4)
    attachedMesh(pincer,[ellipsoid(side*.18,.26,0,.19,.38,.17,side*-.38),
      ellipsoid(side*.12,.49,.01,.13,.22,.13,side*.54)],orange)
  }
  attachedMesh(crab,belly,orange)
  attachedMesh(crab,eyes,cream)
  attachedMesh(crab,pupils,navy)

  const octopus=mount(root,'巨大タコ看板',13.8,7.5,-z,-1)
  octopus.scale.setScalar(1.25)
  attachedMesh(octopus,[new BoxGeometry(1.9,.35,1.16).translate(0,-.21,-.74)],navy)
  attachedMesh(octopus,[ellipsoid(0,.66,0,1.22,1.41,.89),ellipsoid(0,-.18,.20,1.24,.61,.71)],red)
  attachedMesh(octopus,[-1,1].map(side=>ellipsoid(side*.44,.65,.74,.25,.32,.18)),cream)
  attachedMesh(octopus,[-1,1].map(side=>ellipsoid(side*.44,.61,.896,.108,.16,.08)),navy)
  attachedMesh(octopus,[ellipsoid(0,.10,.80,.32,.24,.22)],orange)
  attachedMesh(octopus,[ellipsoid(0,.10,.99,.18,.112,.062)],navy)
  for(let index=0; index<8; index++) {
    const angle=(index+.25)*Math.PI/4, x=Math.cos(angle), depth=Math.sin(angle)
    const limb=hinge(octopus,`OctopusArm_${index}`,x*.68,-.32,depth*.42,'z',.21,index*.77,2)
    const direction=x>=0?1:-1
    const curve=new CatmullRomCurve3([
      new Vector3(),new Vector3(x*.46,-.47,depth*.56+.2),
      new Vector3(x*1.13,-.84,depth*.95+.36),
      new Vector3(x*1.79,-.49,depth*1.24+.43),new Vector3(x*1.9-direction*.07,.12,depth*1.16+.49),
    ])
    const tube=new TubeGeometry(curve,14,.25,9)
    const positions=tube.attributes.position
    for (let ring=0;ring<=14;ring++) {
      const center=curve.getPointAt(ring/14)
      const factor=1.36-.99*(ring/14)**1.24
      for (let corner=0;corner<=9;corner++) {
        const vertex=ring*10+corner
        positions.setXYZ(vertex,center.x+(positions.getX(vertex)-center.x)*factor,
          center.y+(positions.getY(vertex)-center.y)*factor,center.z+(positions.getZ(vertex)-center.z)*factor)
      }
    }
    tube.computeVertexNormals()
    attachedMesh(limb,[tube],red)
    const suckers=[]
    for(let cup=0;cup<5;cup++) {
      const p=curve.getPointAt(.18+cup*.148)
      suckers.push(ellipsoid(p.x,p.y-.04,p.z+.23-cup*.025,.13-cup*.012,.12-cup*.01,.046))
    }
    attachedMesh(limb,suckers,orange)
  }

  const period = 8
  const rate = Math.PI*2/period
  const animate = (time:number) => {
    for (const {node,axis,amplitude,phase,speed} of joints) node.rotation[axis]=amplitude*Math.sin(time*rate*speed+phase)
  }
  animate(0)
  if (!portable) return animate
  const frames=64
  const times=Array.from({length:frames+1},(_,frame)=>period*frame/frames)
  const tracks=joints.map(({node,axis,amplitude,phase,speed})=>{
    const values:number[]=[]
    const angles=new Euler(), rotation=new Quaternion()
    for (const time of times) {
      angles[axis]=amplitude*Math.sin(time*rate*speed+phase)
      values.push(...rotation.setFromEuler(angles).toArray())
    }
    return new QuaternionKeyframeTrack(`${node.name}.quaternion`,times,values)
  })
  root.animations.push(new AnimationClip('立体看板の動き',period,tracks))
  return animate
}

export function makeSignUV(geometry:BufferGeometry, u0:number, v0:number, u1:number, v1:number) {
  const uv = geometry.attributes.uv
  const remapped = []
  for (let i=0;i<uv.count;i++) remapped.push(u0+(u1-u0)*uv.getX(i),v0+(v1-v0)*uv.getY(i))
  geometry.setAttribute('uv',new Float32BufferAttribute(remapped,2))
}
