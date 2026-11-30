import {
  AnimationClip, BackSide, CanvasTexture, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
  NumberKeyframeTrack, PlaneGeometry, RepeatWrapping, ShaderMaterial,
  SphereGeometry, SRGBColorSpace, Vector3,
} from 'three'

export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')!
}

export function colorTexture(ctx: CanvasRenderingContext2D) {
  const texture = new CanvasTexture(ctx.canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

export function mineralTexture(seed: number, paving: boolean) {
  const ctx = canvasOf(256,256)
  const pixels = ctx.createImageData(256,256)
  const random = randomSequence(seed)
  for (let y=0; y<256; y++) for (let x=0; x<256; x++) {
    const grain = random()
    const seam = paving && (y%32<1 || (x+((y>>5)%2)*32)%64<1)
    const waviness = Math.sin(x*Math.PI/16+y*Math.PI/32)*3 + Math.cos(y*Math.PI/16)*4
    const tint = seam ? 110+grain*20 : 196+grain*30+waviness
    pixels.data.set([tint,tint-1,tint-3,255], (y*256+x)*4)
  }
  ctx.putImageData(pixels,0,0)
  const texture = colorTexture(ctx)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.anisotropy = 4
  return texture
}

export interface ReflectedFacade {
  x: number
  width: number
  height: number
  side: -1 | 1
  wall: string
  sign?: string
}

const skyColor = `
  vec3 sky(vec3 ray) {
    return mix(vec3(.53,.75,.87),vec3(.062,.32,.68),smoothstep(0.,.85,ray.y));
  }
`

export function buildDaySky(root: Group, sunDirection: Vector3) {
  const material = new ShaderMaterial({
    side: BackSide, depthWrite: false,
    uniforms: { sunDirection: { value: sunDirection } },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z=gl_Position.w*.99999;
      }
    `,
    fragmentShader: `
      uniform vec3 sunDirection;
      varying vec3 vDirection;
      ${skyColor}
      void main() {
        vec3 d=normalize(vDirection);
        vec3 color=sky(d);
        float solar=max(dot(d,sunDirection),0.);
        color+=vec3(1.,.85,.65)*(.28*pow(solar,20.)+2.*smoothstep(.9994,.9997,solar));
        vec2 p=d.xz/(max(.18,d.y)+.15);
        float streak=sin(p.x*5.2+p.y*.9+sin(p.y*2.1)*1.5)*sin(p.y*12.+p.x*5.);
        float wisps=sin(p.y*38.+p.x*9.+sin(p.x*8.+p.y*5.)*1.5);
        float cloud=smoothstep(.26,.90,streak*.58+.27*wisps+.15*sin(p.x*19.-p.y*4.));
        color=mix(color,vec3(.86,.91,.96),cloud*smoothstep(.07,.26,d.y)*.59);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const dome = new Mesh(new SphereGeometry(112,32,18),material)
  dome.name = '晴天の空'
  dome.renderOrder = -1
  root.add(dome)
}

export function buildCanal(root: Group, facades: readonly ReflectedFacade[], bridge: number, halfWidth: number, bankFront: number, sunDirection: Vector3, portable: boolean) {
  if (portable) return buildPortableCanal(root,halfWidth)
  const ctx = canvasOf(1024,128)
  // Two strips stand in for the banks in the reflected view. No second scene render.
  for (const facade of facades) {
    const row = facade.side===-1 ? 0 : 64
    const x = (facade.x-facade.width/2+100)*5.12
    const width = facade.width*5.12
    const top = row+64-Math.min(63,facade.height*1.55)
    ctx.fillStyle = facade.wall
    ctx.fillRect(x,top,width,row+64-top)
    ctx.fillStyle = '#637c8a'
    for (let y=top+4; y<row+57; y+=5) {
      for (let column=x+5; column<x+width-4; column+=11) ctx.fillRect(column,y,7,2.6)
    }
    if (facade.sign) {
      ctx.fillStyle = facade.sign
      ctx.fillRect(x+width*.12,row+42,width*.77,12)
      ctx.fillStyle = '#efe0a1'
      ctx.fillRect(x+width*.29,row+47,width*.43,2)
    }
    ctx.fillStyle = '#776e63'
    ctx.fillRect(x,row+60,width,4)
  }
  const reflection = colorTexture(ctx)
  const time = { value: 0 }
  const material = new ShaderMaterial({
    fog: false,
    uniforms: { time, bankFront: { value: bankFront }, reflection: { value: reflection }, sunDirection: { value: sunDirection } },
    vertexShader: `
      varying vec3 p;
      void main() {
        p=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      varying vec3 p;
      uniform float time, bankFront;
      uniform sampler2D reflection;
      uniform vec3 sunDirection;
      ${skyColor}
      void main() {
        float a=1.7*p.x+.84*p.z-time*1.6;
        float b=-.42*p.x+2.5*p.z+time*1.12;
        float c=4.2*p.z+.71*p.x+1.95*time+.8*sin(a*.54);
        vec3 normal=normalize(vec3(.071*cos(a)+.028*cos(b),1.,.062*cos(b)+.026*cos(c)));
        vec3 view=normalize(cameraPosition-p);
        vec3 ray=reflect(-view,normal);
        vec3 reflected=sky(ray);
        float side=step(0.,ray.z);
        float wallZ=mix(-bankFront,bankFront,side);
        float distanceAlong=(wallZ-p.z)/max(.025,abs(ray.z))*(side*2.-1.);
        vec2 hit=p.xz+ray.xz*distanceAlong;
        float height=p.y+ray.y*distanceAlong;
        vec2 uv=vec2((hit.x+100.)/200.,
          (clamp(height*1.55,.5,63.5)+mix(64.,0.,side))/128.);
        vec4 building=texture2D(reflection,uv);
        float present=step(.001,uv.x)*step(uv.x,.999)*step(0.,distanceAlong)*step(height,40.55);
        reflected=mix(reflected,building.rgb*.85,building.a*present*.86);
        float fresnel=.24+.65*pow(1.-clamp(dot(normal,view),0.,1.),4.);
        float glint=pow(max(dot(ray,sunDirection),0.),135.);
        float dark=1.-.32*exp(-.2*max(0.,abs(p.x)-${bridge.toFixed(2)}));
        vec3 water=mix(vec3(.025,.145,.128),reflected,fresnel)*dark;
        water+=vec3(1.,.83,.48)*glint*.62;
        water+=vec3(.09,.18,.16)*pow(.5+.5*sin(c),14.)*(.35+.65*pow(.5+.5*sin(a*.6),2.));
        water=mix(water,vec3(.47,.67,.76),1.-exp(-.000065*dot(cameraPosition-p,cameraPosition-p)));
        gl_FragColor=vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  for (const side of [-1,1]) {
    const length = 100
    const surface = new Mesh(new PlaneGeometry(length,halfWidth*2).rotateX(-Math.PI/2),material)
    surface.name = '道頓堀川'
    surface.position.set(side*length/2,-4.25,0)
    root.add(surface)
  }
  return time
}

function buildPortableCanal(root:Group, halfWidth:number) {
  const ctx=canvasOf(512,256)
  const pixels=ctx.createImageData(512,256)
  const random=randomSequence(24)
  for(let y=0;y<256;y++) for(let x=0;x<512;x++) {
    const u=x/512*2*Math.PI, v=y/256*2*Math.PI
    const wave=Math.sin(22*v+u*5+1.1*Math.sin(u*3+v*2))
    const glint=Math.max(0,wave)**9*(.4+.6*Math.sin(u*7-v*3)**2)
    const drift=Math.sin(u*13+v*2+.52*Math.cos(v*11))*.5+.5
    const variation=drift*16+glint*67+random()*7
    pixels.data.set([40+variation,88+variation,84+variation*1.15,255],(y*512+x)*4)
  }
  ctx.putImageData(pixels,0,0)
  const map=colorTexture(ctx)
  map.wrapS=map.wrapT=RepeatWrapping
  map.repeat.set(2,1)
  const material=new MeshStandardMaterial({map,metalness:.20,roughness:.27})
  const tracks=[]
  for(const side of [-1,1]) {
    const length=100
    const geometry=new PlaneGeometry(length,halfWidth*2,77,18).rotateX(-Math.PI/2)
    const vertices=geometry.attributes.position
    geometry.morphTargetsRelative=true
    geometry.morphAttributes.position=[0,Math.PI/2,Math.PI,3*Math.PI/2].map(phase=>{
      const delta=[]
      for(let i=0;i<vertices.count;i++) {
        const x=vertices.getX(i)+side*length/2, z=vertices.getZ(i)
        delta.push(0,.095*Math.sin(x*1.65+z*.84+phase)+.048*Math.sin(-x*.48+z*2.5+phase),0)
      }
      return new Float32BufferAttribute(delta,3)
    })
    const water=new Mesh(geometry,material)
    water.name=side<0?'Canal_West':'Canal_East'
    water.position.set(side*length/2,-4.25,0)
    water.morphTargetInfluences![0]=1
    for(let phase=0;phase<4;phase++) {
      const weights=Array.from({length:5},(_,frame)=>frame%4===phase?1:0)
      tracks.push(new NumberKeyframeTrack(`${water.name}.morphTargetInfluences[${phase}]`,[0,1,2,3,4],weights))
    }
    root.add(water)
  }
  root.animations.push(new AnimationClip('道頓堀川の波',4,tracks))
  return {value:0}
}
