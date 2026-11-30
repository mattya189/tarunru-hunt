import {
  BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace,
  Vector3,
} from 'three'

type Material = MeshStandardMaterial | MeshBasicMaterial

class Surface {
  private readonly positions: number[] = []
  private readonly colors: number[] = []
  private readonly uvs: number[] = []
  private readonly faces: number[] = []

  vertex(x: number, y: number, z: number, color: Color, u = 0, v = 0) {
    const index = this.positions.length / 3
    this.positions.push(x, y, z)
    this.colors.push(color.r, color.g, color.b)
    this.uvs.push(u,v)
    return index
  }

  get empty() { return this.faces.length === 0 }

  triangle(a: number, b: number, c: number) { this.faces.push(a, b, c) }

  quad(a: number, b: number, c: number, d: number) { this.faces.push(a, b, d, b, c, d) }

  mesh(name: string, material: Material) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    if (material.map) geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2))
    geometry.setIndex(this.faces)
    geometry.computeVertexNormals()
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    return mesh
  }
}

const TAU = Math.PI * 2
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const point = (x: number, y: number, z: number) => new Vector3(x, y, z)
const hue = (value: string) => new Color(value)
const soil = hue('#595037')
const moss = hue('#556737')
const light = hue('#b0a46b')

function groundNoise() {
  let seed = 7829
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  return [4, 8, 16, 32, 64].map(size => {
    const values = Array.from({length: size*size}, rand)
    return (u: number, v: number) => {
      const x = u*size, y = v*size, ix = Math.floor(x), iy = Math.floor(y)
      const get = (a: number, b: number) => values[(a & (size-1)) + (b & (size-1))*size]
      const fade = (t: number) => t*t*(3-2*t)
      const tx = fade(x-ix), ty = fade(y-iy)
      return (get(ix,iy)*(1-tx)+get(ix+1,iy)*tx)*(1-ty) + (get(ix,iy+1)*(1-tx)+get(ix+1,iy+1)*tx)*ty
    }
  })
}

function detailTexture(kind: 'soil' | 'bark' | 'rock') {
  const canvas = document.createElement('canvas')
  const size = canvas.width = canvas.height = kind === 'soil' ? 256 : 128
  const context = canvas.getContext('2d')!
  const pixels = context.createImageData(size, size)
  const [large, medium, small, grain, fleck] = groundNoise()
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x/size, v = y/size
    const detail = .36*medium(u,v) + .32*small(u,v) + .20*grain(u,v) + .12*fleck(u,v)
    const groove = small(u*2+medium(u,v)*.08,v*.25)**2
    const tint = kind === 'bark' ? 176+50*detail-95*groove :
      kind === 'rock' ? 161+76*detail+14*large(u,v) :
      129+55*large(u,v)+77*detail
    const ochre = kind === 'soil' ? 14*small(u,v)-4 : 0
    pixels.data.set([tint+ochre,tint+3,tint-ochre,255],(y*size+x)*4)
  }
  context.putImageData(pixels, 0, 0)
  if (kind === 'soil') {
    // Baked fragments of leaf litter and tiny pebbles stay flush with the hitbox floor.
    let seed = 51339
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
    const litter = ['#9a805b','#71694a','#b29773','#859075','#5b5345','#ad9b79']
    for (let i = 0; i < 810; i++) {
      const x = rand()*size, y = rand()*size, length = 1+rand()**3*10
      context.save()
      context.translate(x,y)
      context.rotate(rand()*TAU)
      context.globalAlpha = .25+rand()*.35
      context.fillStyle = litter[i%litter.length]
      context.beginPath()
      context.ellipse(0,0,length/2,length*(.15+rand()*.23),0,0,TAU)
      context.fill()
      context.restore()
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  if (kind === 'soil') {
    texture.repeat.set(28,28)
    texture.anisotropy = 4
  }
  texture.colorSpace = SRGBColorSpace
  return texture
}

function buildFloor(root: Group, radius: number) {
  const geometry = new PlaneGeometry(194, 194, 104, 104).rotateX(-Math.PI/2)
  const positions = geometry.attributes.position
  const colors: number[] = []
  const [cloud, patch, speckle] = groundNoise()
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i), r = Math.hypot(x, z)
    const u = x/45, v = z/45
    const mottling = .54*cloud(u,v)+.32*patch(u,v)+.14*speckle(u,v)
    const sun = clamp01((mottling-.43)*3.1)**2
    const edge = clamp01((r-radius+3)/13)
    const color = soil.clone().lerp(moss, edge*.54 + clamp01(mottling)*.40)
      .lerp(light, sun*(.64-.39*edge)).multiplyScalar(1-edge*.18)
    colors.push(color.r, color.g, color.b)
    // The camera can leave the gameplay boundary. Keep its entire foreground apron level.
    const rise = clamp01((r-radius-15)/21)
    const basin = Math.hypot(x/12,(z+49)/7)
    const terrain = rise*(.65*Math.sin(x*.32)*Math.cos(z*.22) + .45*Math.cos(x*.18+z*.25))
    positions.setY(i, terrain - .89*clamp01((1.15-basin)*8))
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const floor = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, map: detailTexture('soil'), roughness: .96 }))
  floor.name = 'Open forest clearing'
  floor.receiveShadow = true
  root.add(floor)
}

export function buildDeepwood(root: Group, radius: number) {
  buildFloor(root, radius)
  let seed = 186283
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const range = (min: number, max: number) => min + (max-min)*rand()
  const sectors = Array.from({ length: 8 }, () => ({
    wood: new Surface(), leaf: new Surface(), stone: new Surface(),
  }))
  let {wood,leaf,stone} = sectors[0]
  const water = new Surface()
  function useSector(x: number, z: number) {
    const index = Math.floor((Math.atan2(z,x)/TAU+1)*sectors.length) % sectors.length
    const sector = sectors[index]
    wood = sector.wood
    leaf = sector.leaf
    stone = sector.stone
  }
  const bark = hue('#544032'), darkBark = hue('#413127'), liana = hue('#626338')
  const fern = hue('#698141'), green = hue('#244b34'), lime = hue('#9fb94d')
  const rock = hue('#515e55'), greenRock = hue('#515e2d')

  function tube(surface: Surface, path: Vector3[], radii: number[], sides: number, base: Color, flutes = 0) {
    const axis = new Vector3(), u = new Vector3(), v = new Vector3()
    const rings: number[][] = []
    const streaks = Array.from({ length: sides }, () => range(.62, 1.24))
    for (let j = 0; j < path.length; j++) {
      const p = path[j]
      axis.subVectors(path[Math.min(j+1, path.length-1)], path[Math.max(j-1, 0)]).normalize()
      u.set(-axis.z, 0, axis.x)
      if (u.lengthSq() < .001) u.set(1, 0, 0)
      u.normalize()
      v.crossVectors(axis,u)
      rings.push(streaks.map((shade, i) => {
        const angle = i/sides*TAU
        const r = radii[j]*(1+flutes*Math.cos(angle*5+j*.21))
        const a = r*Math.cos(angle), b = r*Math.sin(angle)
        const color = base.clone().multiplyScalar(shade*range(.86, 1.08))
        return surface.vertex(p.x+u.x*a+v.x*b, p.y+u.y*a+v.y*b, p.z+u.z*a+v.z*b, color, i/sides*2, p.y*.18+p.x*.13+p.z*.11)
      }))
      if (!j) continue
      for (let i = 0; i < sides; i++) {
        const k = (i+1)%sides
        surface.quad(rings[j-1][i], rings[j-1][k], rings[j][k], rings[j][i])
      }
    }
  }

  // Folded blades and opposite pairs of fern leaflets keep the silhouette entirely 3D.
  function blade(x: number, y: number, z: number, angle: number, length: number, width: number, rise: number, color: Color) {
    const dx = Math.cos(angle), dz = Math.sin(angle)
    const midX = x+dx*length*.49, midY = y+rise*.73+width*.22, midZ = z+dz*length*.49
    const base = leaf.vertex(x,y,z,color.clone().multiplyScalar(.68))
    const left = leaf.vertex(midX+dz*width,midY-width*.24,midZ-dx*width,color)
    const right = leaf.vertex(midX-dz*width,midY-width*.50,midZ+dx*width,color.clone().multiplyScalar(.78))
    const rib = leaf.vertex(midX,midY,midZ,color.clone().multiplyScalar(1.12))
    const tip = leaf.vertex(x+dx*length,y+rise,z+dz*length,color.clone().multiplyScalar(.88))
    leaf.triangle(base,left,rib); leaf.triangle(left,tip,rib)
    leaf.triangle(base,rib,right); leaf.triangle(rib,tip,right)
  }

  function fernCluster(x: number, z: number, size: number, y = 0) {
    const angle = range(0, TAU)
    const color = fern.clone().lerp(lime, rand()*.45).multiplyScalar(range(.68,1.12))
    for (let f = 0; f < 6; f++) {
      const a = angle+f*TAU/6+range(-.32,.32), length = size*range(.66,1.22)
      const dx = Math.cos(a), dz = Math.sin(a)
      for (let l = 0; l < 7; l++) {
        const t = (l+1)/8, reach = length*(.36*Math.sin(t*Math.PI))+.02
        const h = size*(.43*Math.sin(t*2.62)+.15*t)
        for (const side of [-1, 1]) blade(x+dx*t*length,y+h,z+dz*t*length,a+side*1.09,
          reach,reach*.19,.08*size,color)
      }
      blade(x+dx*length*.83,y+size*.36,z+dz*length*.83,a,length*.25,length*.047,-size*.03,color)
    }
  }

  function crown(x: number, y: number, z: number, size: number, amount: number) {
    const shade = green.clone().lerp(fern, range(.09,.55))
    for (let i = 0; i < amount; i++) {
      const a = range(0,TAU), distance = Math.sqrt(rand())*size, h = range(-1,1)*size*.32
      const length = size*range(.17,.50)
      blade(x+Math.cos(a)*distance,y+h,z+Math.sin(a)*distance,a+range(-1.2,1.2),
        length,length*range(.14,.30),range(-.45,.37)*length,shade.clone().multiplyScalar(range(.68,1.42)))
    }
  }

  function tree(x: number, z: number, height: number, girth: number, hero: boolean) {
    useSector(x,z)
    const leanX = range(-2.6,2.6), leanZ = range(-2.2,2.2)
    const top = point(x+leanX,height,z+leanZ)
    const base = bark.clone().lerp(darkBark,rand())
    tube(wood,[point(x,-1,z),point(x,.9,z),point(x+.17,3.1,z),point(x+leanX*.55,height*.46,z+leanZ*.37),
      point(x+leanX*.78,height*.72,z+leanZ*.8),top], [girth*1.52,girth*1.19,girth*.86,girth*.69,girth*.44,.03],hero?24:12,base,.21)
    const spin = range(0,TAU)
    for (let i = 0; i < (hero?6:3); i++) {
      const a = spin+i*TAU/(hero?6:3), length = girth*range(1.8,3.3)
      const dx = Math.cos(a)*length, dz = Math.sin(a)*length
      tube(wood,[point(x+dx*.11,girth*1.6,z+dz*.11),point(x+dx*.30,girth*.64,z+dz*.30),
        point(x+dx*.59,girth*.26,z+dz*.59),point(x+dx*.82,girth*.09,z+dz*.90),point(x+dx,-.64,z+dz)],
      [girth*.50,girth*.47,girth*.31,girth*.14,.02],8,base,.13)
    }
    for (let i = 0; i < (hero?6:3); i++) {
      const a = spin+i*2.39, reach = height*range(.19,.34)
      const dx = Math.cos(a)*reach, dz = Math.sin(a)*reach, h = height*range(.69,.91)
      tube(wood,[point(top.x-leanX*.28,h-height*.17,top.z-leanZ*.28),point(top.x+dx*.36,h-height*.10,top.z+dz*.41),
        point(top.x+dx*.66,h-height*.045,top.z+dz*.74),point(top.x+dx,h,top.z+dz)],
      [girth*.53,girth*.37,girth*.22,.025],8,base)
      crown(top.x+dx,h,top.z+dz,reach*.77,hero?103:55)
      if (!hero || i > 3) continue
      const drop = range(7,13)
      for (let vine = 0; vine < 2; vine++) {
        const path = Array.from({ length: 13 }, (_, j) => {
          const t = j/12, winding = t*9+a+vine*2.4
          return point(top.x+dx*.76+vine*.46+Math.sin(winding)*t*.69,
            h-drop*t,top.z+dz*.76+Math.cos(winding)*t*.66)
        })
        tube(wood,path,path.map((_,j) => .092-j*.004),5,liana)
      }
    }
    if (hero) {
      for (let i = 0; i < 3; i++) {
        const path = Array.from({ length: 25 }, (_, j) => {
          const t = j/24, angle = spin+i*2.05+t*(i===1?-11:13), r = girth*(1.17-t*.60)
          return point(x+leanX*t*.64+Math.cos(angle)*r,.55+height*.62*t,z+leanZ*t*.65+Math.sin(angle)*r)
        })
        tube(wood,path,path.map((_,j) => .16-j*.0045),6,liana)
      }
    }
    crown(top.x,height*.96,top.z,height*.24,hero?145:76)
  }

  function boulder(x: number, y: number, z: number, sx: number, sy: number, sz: number) {
    const start = range(0,TAU)
    const bands = [ .82, 1, .77, .36 ].map((r,j) =>
      Array.from({ length: 9 }, (_,i) => {
        const a = start+i*TAU/9+j*.16, scatter = range(.81,1.21)
        const shade = rock.clone().lerp(greenRock,clamp01(j*.26+range(-.36,.36))).multiplyScalar(range(.74,1.24))
        return stone.vertex(x+Math.cos(a)*sx*r*scatter,y+sy*(j*.30+range(-.10,.11)),
          z+Math.sin(a)*sz*r*scatter,shade,i/9*2,(y+sy*j*.30)*.25)
      }))
    const cap = stone.vertex(x+sx*.15,y+sy*.99,z-sz*.10,greenRock,1,(y+sy)*.25)
    for (let i = 0; i < 9; i++) {
      const k = (i+1)%9
      for (let j = 1; j < bands.length; j++) stone.quad(bands[j-1][i],bands[j][i],bands[j][k],bands[j-1][k])
      stone.triangle(bands[3][i],cap,bands[3][k])
    }
  }

  // The nearest tall scenery sits beyond the chase camera's normal edge-of-arena sweep.
  const apron = radius+17
  for (let i = 0; i < 18; i++) {
    const a = (i+.26)*TAU/18
    const r = apron+range(4.5,10)
    const x = Math.cos(a)*r, z = Math.sin(a)*r
    if (z < -36 && Math.abs(x) < 18) continue
    const hero = i%3===0 || z < -14 && Math.abs(x)<34
    tree(x,z,hero?range(20,27):range(14,22),hero?range(2.05,2.95):range(.93,1.52),hero)
  }
  for (let i = 0; i < 25; i++) {
    const a = (i+.41)*TAU/25, r = apron+range(18,35)
    tree(Math.cos(a)*r,Math.sin(a)*r,range(15,28),range(.83,1.75),false)
  }

  // Overlapping broadleaf plants fill the understory between the giant trunks.
  for (let i = 0; i < 220; i++) {
    const a = range(0,TAU), r = apron+range(-5.2,17)
    const x = Math.cos(a)*r, z = Math.sin(a)*r
    if (z < -41 && Math.abs(x)<15) continue
    useSector(x,z)
    const size = range(.75,2.8), spin = range(0,TAU)
    const shade = green.clone().lerp(lime,range(.22,.62)).multiplyScalar(range(.70,1.13))
    for (let j = 0; j < 13; j++) {
      const a = spin+j*2.39, reach = range(.18,1.25)*size
      const y = size*(.64+1.4*rand())
      const dx = Math.cos(a), dz = Math.sin(a)
      if (j < 6) tube(wood,[point(x,-.30,z),point(x+dx*reach*.20,y*.54,z+dz*reach*.20),
        point(x+dx*reach*.50,y,z+dz*reach*.50)], [.048,.032,.012],4,liana)
      blade(x+dx*reach*.48,y,z+dz*reach*.48,a,range(.66,1.47)*size,range(.14,.32)*size,
        range(-.60,.43)*size,shade)
    }
  }
  for (let i = 0; i < 87; i++) {
    const a = range(0,TAU), r = radius+range(2.8,31)
    const x = Math.cos(a)*r, z = Math.sin(a)*r
    if (z < -40 && Math.abs(x)<12) continue
    useSector(x,z)
    const clearApron = r < apron-4
    fernCluster(x,z,clearApron ? range(.45,1.08) : range(1.17,2.4))
    if (i%3===0) boulder(x+.33,-.18,z-.26,range(.45,1.7),clearApron ? range(.25,.64) : range(.7,2.8),range(.49,1.65))
  }

  // Fill the horizon with overlapping foliage and leave only distant gaps in the sky.
  for (let i = 0; i < 43; i++) {
    const a = (i+.24)*TAU/43
    const r = range(73,91)
    const x = Math.cos(a)*r, z = Math.sin(a)*r
    useSector(x,z)
    crown(x,range(3.7,10.4),z,range(4.9,7.6),32)
    crown(x,range(9.1,16.6),z,range(4.8,7.2),15)
  }

  // Wet escarpment, two ribbon falls and a plunge pool north of the clearing.
  useSector(0,-55)
  for (let i = 0; i < 16; i++) {
    const x = (i-7.5)*2.44
    const height = 16 - Math.abs(x)*.37 + range(-1.8,1.8)
    boulder(x,-.5,-56.4+range(-1.4,1.2),range(2.3,4.4),height,range(3.4,5.3))
    boulder(x+range(-1,1),height*.35,-57.5+range(-1,1),range(1.8,3.0),height*.69,range(3.4,4.7))
    boulder(x,-.42,-53+range(-.8,.8),range(1.3,2.9),height*range(.19,.49),range(1.1,2.4))
    if (i%2===0) fernCluster(x,-52,1.6,height*.82)
  }

  boulder(-3.4,11.0,-55.5,4.4,5.4,4.1)
  boulder(2.7,9.4,-55.8,3.5,5.3,4.4)

  const jade = hue('#417f72')
  const pool = water.vertex(0,.08,-50,jade)
  const rim: number[] = []
  for (let i = 0; i < 42; i++) {
    const a = i*TAU/42, dr = 1+.043*Math.sin(a*7)+.062*Math.cos(a*3)
    rim.push(water.vertex(Math.cos(a)*12*dr,.071,-49+Math.sin(a)*7*dr,jade.clone().multiplyScalar(range(.53,.95))))
  }
  for (let i = 0; i < rim.length; i++) water.triangle(pool,rim[(i+1)%rim.length],rim[i])
  root.add(water.mesh('Waterfall plunge pool',new MeshStandardMaterial({
    vertexColors: true, roughness: .23, metalness: .10, emissive: 0x071c18, side: DoubleSide,
  })))

  const canvas = document.createElement('canvas')
  canvas.width = 64; canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const data = ctx.createImageData(64,128)
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    const u = x/64, v = y/128
    const white = .5+.29*Math.sin(TAU*(u*11 + v)) + .15*Math.sin(TAU*(u*23 - v*3))
    const foam = Math.round(190+62*white+range(-9,10))
    const alpha = Math.round(Math.sin(u*Math.PI)**.57 * (166+65*white))
    data.data.set([foam-28,foam-8,foam,alpha],(y*64+x)*4)
  }
  ctx.putImageData(data,0,0)
  const stream = new CanvasTexture(canvas)
  stream.colorSpace = SRGBColorSpace
  stream.wrapT = RepeatWrapping
  stream.repeat.y = 2
  const wet = new MeshBasicMaterial({ map: stream, transparent: true, opacity: .88, depthWrite: false, side: DoubleSide, forceSinglePass: true })
  for (const [x,height,width,depth] of [[-3.5,16.4,4.1,-49.6],[2.5,14.8,2.65,-49.8]]) {
    const ribbon = new PlaneGeometry(width,height,8,12)
    const positions = ribbon.attributes.position
    for (let i = 0; i < positions.count; i++) {
      const u = positions.getX(i)/width*2, t = positions.getY(i)/height+.5
      positions.setX(i,positions.getX(i)*(1+.20*(1-t))+(1-t)*.7)
      const crest = clamp01((t-.79)/.21)
      positions.setY(i,positions.getY(i)-height*.146*crest**2)
      positions.setZ(i,.38*(1-u*u)+1.19*(1-t)**4-5.9*crest**2+.18*Math.sin(t*6+u*3))
    }
    const fall = new Mesh(ribbon,wet)
    fall.position.set(x,height/2+.12,depth)
    fall.name = 'Waterfall ribbon'
    root.add(fall)
  }

  const hazeCanvas = document.createElement('canvas')
  hazeCanvas.width = hazeCanvas.height = 64
  const haze = hazeCanvas.getContext('2d')!
  const glow = haze.createRadialGradient(32,32,2,32,32,31)
  glow.addColorStop(0,'rgba(226,246,208,0.70)')
  glow.addColorStop(.38,'rgba(220,240,204,0.38)')
  glow.addColorStop(1,'rgba(215,238,203,0)')
  haze.fillStyle = glow
  haze.fillRect(0,0,64,64)
  const vapour = new CanvasTexture(hazeCanvas)
  vapour.colorSpace = SRGBColorSpace
  const mist = new MeshBasicMaterial({ map: vapour, side: DoubleSide, transparent: true, depthWrite: false, opacity: .69, forceSinglePass: true })
  for (const [x,z,w,h] of [[-3,-47,12,4],[3,-45.6,13,3.4],[-7,-46,9,2.2]]) {
    const spray = new Mesh(new PlaneGeometry(w,h),mist)
    spray.name = 'Waterfall mist'
    spray.position.set(x,h*.40,z)
    root.add(spray)
  }
  const rays = new MeshBasicMaterial({ map: vapour, color: 0xffedaa, side: DoubleSide,
    transparent: true, depthWrite: false, opacity: .38, forceSinglePass: true })
  for (const [x,y,z,width,height] of [[-16,10,-42,4,25],[-10,12,-44,6,27],[16,9,-44,3.5,19]]) {
    const ray = new Mesh(new PlaneGeometry(width,height),rays)
    ray.position.set(x,y,z)
    ray.rotation.set(.11,.18,-.38)
    ray.name = 'Canopy sunlight'
    root.add(ray)
  }

  const barkMaterial = new MeshStandardMaterial({
      vertexColors: true, roughness: .93, map: detailTexture('bark'),
  })
  const rockMaterial = new MeshStandardMaterial({
      vertexColors: true, roughness: .89, map: detailTexture('rock'),
  })
  const leafMaterial = new MeshStandardMaterial({
      vertexColors: true, roughness: .84, side: DoubleSide,
  })
  // Merge by material within each sector so the renderer can cull the forest behind the camera.
  for (const sector of sectors) {
    if (!sector.wood.empty) root.add(sector.wood.mesh('Kapok trunks, buttress roots and lianas',barkMaterial))
    if (!sector.stone.empty) root.add(sector.stone.mesh('Mossy rock and layered escarpment',rockMaterial))
    if (!sector.leaf.empty) root.add(sector.leaf.mesh('Rainforest canopy and fern fronds',leafMaterial))
  }

  return (dt: number) => { stream.offset.y = (stream.offset.y+dt*.64)%1 }
}
