import {
  BoxGeometry, CanvasTexture, Color, DodecahedronGeometry, Group, InstancedMesh,
  Mesh, MeshLambertMaterial, Object3D, PlaneGeometry, SRGBColorSpace,
} from 'three'

// A fictional hillside campus. Scenery starts behind the camera's orbit buffer.
export function buildSchool(root: Group, radius: number) {
  let seed = 79
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#bd976d'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 28000; i++) {
    const r = i < 750 ? 5 + random()*38 : 1 + random()*2
    ctx.fillStyle = random() < .5 ? '#75482b' : '#fff6d0'
    ctx.globalAlpha = r > 4 ? .035 : .17
    ctx.beginPath()
    ctx.ellipse(random()*size, random()*size, r, r*.55, 0, 0, Math.PI*2)
    ctx.fill()
  }
  ctx.globalAlpha = .83
  ctx.strokeStyle = '#fff6de'
  const width = 2*radius + 20
  ctx.translate(512, 512)
  ctx.scale(size/width, size/width)
  ctx.lineWidth = .16
  ctx.strokeRect(-radius, -radius, 2*radius, 2*radius)
  ctx.globalAlpha = .62
  ctx.lineWidth = .11
  ctx.strokeRect(-22, -15, 44, 30)
  ctx.beginPath()
  ctx.arc(0, 0, 5, 0, Math.PI*2)
  ctx.moveTo(0,-15)
  ctx.lineTo(0,15)
  ctx.stroke()
  for (const side of [-1,1]) ctx.strokeRect(side*22,-7,-side*6,14)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const ground = new Mesh(new PlaneGeometry(width,width), new MeshLambertMaterial({map}))
  ground.rotation.x = -Math.PI/2
  ground.receiveShadow = true
  root.add(ground)

  type Part = [color:number, x:number, y:number, z:number, w:number, h:number, d:number, roll?:number, pitch?:number]
  const blocks: Part[] = [], leaves: Part[] = []
  const box = (...part: Part) => blocks.push(part)
  const wall = 0xf1e6cd, tile = 0xa34632, glass = 0x456575, trim = 0x31454c
  box(0x77924b,0,-.35,0,170,.6,170)
  // Terracotta roofs, recessed ribbon windows and deep eaves.
  function wing(x:number,z:number,bays:number,stories:number) {
    const w = bays*3.6, top = stories*3.6
    box(wall,x,top/2,z,w,top,10)
    for (let j=0;j<stories;j++) {
      const y = j*3.6+1.92
      box(trim,x,y,z+5.04,w-.6,2.2,.12)
      for (let i=0;i<bays;i++) {
        const a = x-w/2+1.8+i*3.6
        box(i%4===1?0x7298a7:glass,a,y,z+5.12,3.25,1.96,.08)
        box(0xcac6b6,a,y,z+5.19,.08,2,.08)
        box(wall,a-1.72,y,z+5.21,.22,3.5,.45)
      }
      box(trim,x,y+.49,z+5.22,w,.09,.12)
      box(0xd8cbb8,x,y-1.17,z+5.25,w,.18,.63)
      box(wall,x,y+1.45,z+5.3,w+.3,.24,1.25)
    }
    for(const side of [-1,1]) {
      box(tile,x,top+.94,z+side*3,w+1.2,.32,6.4,0,side*.29)
      box(0x78392c,x,top,z+side*6,w+1.3,.28,.21)
    }
    box(0x853927,x,top+1.87,z,w+1.3,.26,.35)
  }
  wing(-8,-43,14,3)
  wing(26,-46,5,2)
  // Clock above the bridge landing. Hands mark the end of classes.
  box(0xc28b69,4,6,-36.6,6,12,3)
  box(tile,4,12,-36.6,7,.55,4)
  box(trim,4,9.6,-35,3.3,3.3,.25)
  box(0xfff5d5,4,9.6,-34.84,3,3,.1)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    box(trim,4+1.29*Math.sin(a),9.6+1.29*Math.cos(a),-34.76,.09,.24,.06,-a)
  }
  box(trim,4,9.05,-34.68,.12,1.25,.1)
  box(trim,4.4,9.48,-34.68,.94,.15,.1,-.31)
  box(glass,4,5,-35,4,3,.28)
  box(wall,21,3.6,-34,38,.45,3)
  for(let x=2;x<=40;x+=2) {
    box(trim,x,4.36,-32.55,.08,1.15,.09)
    if(x%6===2) box(0xcbbba3,x,1.7,-34,.6,3.5,1.5)
  }
  for(const y of [4.25,4.92]) box(trim,21,y,-32.55,38,.09,.09)
  box(0x809848,49,1.84,-34,20,3.8,18)
  // Gymnasium, clerestory, service doors and covered bench.
  box(wall,-44,5,3,17,10,32)
  for(const side of [-1,1]) box(tile,-44+side*4.6,11,3,9.65,.44,34,-side*.23)
  for(let z=-11;z<=17;z+=4) {
    box(glass,-35.45,7.7,z,.2,2.5,3.6)
    box(0xd0b495,-35.38,4.9,z-2,.46,10,.3)
    if(z%8===1) box(trim,-35.4,1.8,z,.22,3.6,3.2)
  }
  box(0x378576,-34,3.5,3,4,.24,21,0.09)
  for(let z=-7;z<=13;z+=5) box(trim,-32.3,1.8,z,.13,3.6,.13)
  for (const side of [-1,1]) {
    for (let i=-30;i<=30;i+=3) {
      box(trim,side*31,1.2,i,.09,2.4,.09)
      box(trim,i,1.2,side*31,.09,2.4,.09)
    }
    for (const y of [.35,1.3,2.35]) {
      box(trim,side*31,y,0,.08,.08,60)
      box(trim,0,y,side*31,60,.08,.08)
    }
    for (const z of [-3,3]) box(wall,side*29,1.2,z,.15,2.4,.15)
    box(wall,side*29,2.4,0,.15,.15,6.15)
  }
  for(let i=0;i<8;i++){
    const x=35+i*3
    box(0x705139,x,.78,4,.15,1.6,48)
    for(let z=-19;z<28;z+=4) {
      box(0x705139,x,.88,z,.16,1.76,.16)
      box(i%2?0x768f37:0x608036,x,1.48,z,1.45,1.35,4.04)
      leaves.push([0x573450,x-.71,1,z,.24,.4,.25])
    }
  }
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24
    leaves.push([i%2?0x66845b:0x487361,Math.sin(a)*76,-4,Math.cos(a)*76,27,10+random()*8,23])
  }
  for(let i=0;i<86;i++){
    const a=i*2.4, r=57+random()*9
    const x=i<16 ? i*4-30 : Math.sin(a)*r, z=i<16?36:Math.cos(a)*r
    const h=4+random()*5
    box(0x634734,x,h*.4,z,.48,h*.8,.48)
    for(let j=0;j<4;j++) leaves.push([[0x446536,0x669442,0x91a946,0x74962f][j],
      x+Math.sin(j*4)*1.4,h*.7+j*.55,z+Math.cos(j*4)*1.4,2.75,2.65,2.54,random()])
  }
  // Batch static props by geometry. Arena owns and disposes both batches and the pitch.
  function batch(parts:Part[], geometry: BoxGeometry | DodecahedronGeometry) {
    const mesh=new InstancedMesh(geometry,new MeshLambertMaterial({flatShading:true}),parts.length)
    // Keep even the goalposts outside a 10 m chase camera orbit.
    mesh.scale.set(1.24,1,1.24)
    const proxy=new Object3D(), color=new Color()
    parts.forEach(([c,x,y,z,w,h,d,roll=0,pitch=0],i)=>{
      proxy.position.set(x,y,z)
      proxy.scale.set(w,h,d)
      proxy.rotation.set(pitch,0,roll)
      proxy.updateMatrix()
      mesh.setMatrixAt(i,proxy.matrix)
      mesh.setColorAt(i,color.setHex(c))
    })
    root.add(mesh)
  }
  batch(blocks,new BoxGeometry())
  batch(leaves,new DodecahedronGeometry(1))
}
