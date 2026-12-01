import { AnimationClip, BufferGeometry, Color, DoubleSide, Euler, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, Quaternion, QuaternionKeyframeTrack, Raycaster, Vector3 } from 'three'

type Pose=readonly [number,number,number,number,number,number]
const neutral:Pose=[0,0,0,0,0,0]
const left:Pose=[1.05,-.21,-.58,0,-.09,.1]
const right:Pose=[-.21,1.05,0,-.58,-.09,.1]
const crouch:Pose=[-.51,-.51,-.32,-.32,.29,.15]
const poses:Record<string,readonly Pose[]>={
  VeteranWingLeft:[neutral,left],
  VeteranWingRight:[neutral,right],
  VeteranSlashLeft:[left,[-.82,.19,1.5,-.18,.18,-.2],right],
  VeteranSlashRight:[right,[.19,-.82,-.18,1.5,.18,-.2],left],
  VeteranBeamSweep:[neutral,[.22,.67,.26,-.59,-.23,.34]],
  VeteranCrouch:[neutral,crouch],
  VeteranDive:[crouch,[1.22,1.22,-.35,-.35,-.22,-.3],[-1,-1,.82,.82,.31,.24],neutral],
  VeteranJudgment:[neutral,[1.2,1.2,-.56,-.56,-.23,-.45]],
}

export function prepareVeteranModel(asset:Group,clips:AnimationClip[]) {
  const hide=new Color(0xb6b2ae)
  const wingSkin=new Color(0xa1a2a5)
  const wingLining=new Color(0x76596c)
  const armor=new Color(0x555761)
  asset.traverse(node=>{
    if(!(node instanceof Mesh)) return
    const wing=/^wing_[LR]_/.test(node.name)
    const adjust=(source:MeshStandardMaterial)=>{
      const material=source.clone()
      if(wing) material.color.lerp(node.name.endsWith('front')?wingSkin:wingLining,.83)
      else if(/^(body|jaw)_/.test(node.name)) material.color.lerp(hide,.85)
      else if(!/gem|core/.test(node.name)) material.color.lerp(armor,.58)
      material.roughness=Math.max(material.roughness,.65)
      return material
    }
    node.material=Array.isArray(node.material)?node.material.map(adjust):adjust(node.material)
    if(!/^wing_L_|^jaw_/.test(node.name)) return
    const geometry=node.geometry.clone()
    const position=geometry.attributes.position
    const notch=(y:number,center:number,width:number)=>Math.max(0,1-Math.abs(y-center)/width)
    for(let i=0;i<position.count;i++) {
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      if(wing && x<-.9) {
        position.setX(i,x+Math.min(1,(-x-.9)/.56)*(.36*notch(y,.49,.22)+.48*notch(y,.86,.27)))
      } else if(!wing && z>.19 && x>.08) {
        position.setZ(i,z-Math.min(.17,(z-.19)*.75)*(x>.19?1:.45))
      }
    }
    geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere()
    node.geometry=geometry
  })

  const scars=chestScars(asset)
  const shoulder=asset.getObjectByName('Wing_R_Pivot')
  if(shoulder) {
    const geometry=new IcosahedronGeometry(1,0)
    const material=new MeshStandardMaterial({color:0x63616b,roughness:.78,metalness:.17})
    for(let i=0;i<4;i++) {
      const plate=new Mesh(geometry,material)
      plate.position.set(.24+i*.14,.14+i*.072,-.09)
      plate.scale.set(.27-i*.023,.19-i*.014,.23-i*.024)
      plate.rotation.z=.53
      shoulder.add(plate)
    }
  }

  for(const [name,frames] of Object.entries(poses)) {
    const times=frames.map((_,i)=>i/(frames.length-1))
    const tracks=['Wing_L_Pivot','Wing_R_Pivot','world','Tail_Pivot_0'].map((bone,i)=>{
      const rotations=frames.flatMap(pose=>{
        const [ll,rl,ls,rs,pitch,tail]=pose
        const rotation=[new Euler(0,ls,-ll),new Euler(0,-rs,rl),new Euler(pitch,0,0),new Euler(tail,0,0)][i]
        return new Quaternion().setFromEuler(rotation).toArray()
      })
      return new QuaternionKeyframeTrack(bone+'.quaternion',times,rotations)
    })
    clips.push(new AnimationClip(name,1,tracks))
  }
  return (on:boolean)=>{ if(scars) scars.emissiveIntensity=on?1.8:0 }
}

function chestScars(asset:Group) {
  const body=asset.getObjectByName('body_front')
  if(!(body instanceof Mesh)) return
  const material=new MeshStandardMaterial({
    name:'Veteran chest scars',color:0x402e41,roughness:.88,emissive:0x76dcff,emissiveIntensity:0,side:DoubleSide,
  })
  // Project the cuts onto the actual surface so they follow the animated mesh.
  const sampler=new Mesh(body.geometry,material)
  const ray=new Raycaster()
  const direction=new Vector3(0,0,-1)
  const vertices:number[]=[]
  for(let slash=0;slash<3;slash++) {
    const edge:(number[]|undefined)[]=[]
    for(let i=0;i<=18;i++) {
      const t=i/18
      const x=-.60+t*1.09+slash*.115+Math.sin(t*17+slash)*.024
      const y=.46-t*1.17+slash*.20
      const width=.039*Math.sin(Math.PI*t)+.004
      for(const side of [-1,1]) {
        ray.set(new Vector3(x+side*width,y,2),direction)
        const hit=ray.intersectObject(sampler,false)[0]
        edge.push(hit?[hit.point.x,hit.point.y,hit.point.z+.015]:undefined)
      }
    }
    for(let i=0;i<edge.length-2;i+=2) {
      const [a,b,c,d]=edge.slice(i,i+4)
      if(a&&b&&c&&d) vertices.push(...a,...c,...b,...b,...c,...d)
    }
  }
  if(!vertices.length) { material.dispose(); return }
  const geometry=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(vertices,3))
  geometry.computeVertexNormals()
  body.add(new Mesh(geometry,material))
  return material
}
