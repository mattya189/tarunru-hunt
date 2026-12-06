import { ReaperEffects } from './reaper/effects'
import type { Branch } from './reaper/combat'
import { Line, LineSegments, LineBasicMaterial, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Points, PointsMaterial, RingGeometry, SphereGeometry, Vector3 } from 'three'
import { clamp } from './math'
import type { BattleAudio, SoundCue } from './battle-audio'

type Fx = { mesh: Mesh<RingGeometry | SphereGeometry, MeshBasicMaterial>; life: number; total: number; size: number; end: number; strength: number; vx: number; vy: number; vz: number; ring: boolean }
type NumberFx = { node: HTMLSpanElement; p: Vector3; life: number }
export class Effects {
  readonly root = new Group()
  private entries: Fx[] = []
  private numbers: NumberFx[] = []
  private parent = document.querySelector('#numbers')!
  private screen = new Vector3()
  shake = 0
  hitstop = 0
  limit = 32
  private readonly shot = new Mesh(new CylinderGeometry(1,1,1,8),new MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false}))
  private readonly shotAxis = new Vector3(0,1,0)
  private readonly shotDirection = new Vector3()
  private readonly spiral=new Line(new BufferGeometry(),new LineBasicMaterial({color:0xce9aff,transparent:true,opacity:.9,depthWrite:false}))
  private readonly scanMark=document.createElement('i')
  private readonly sights=new LineSegments(new BufferGeometry(),new LineBasicMaterial({color:0xb4ffff,transparent:true,opacity:.8,depthWrite:false}))
  private scanPoint?:Vector3
  scanLines(p:Vector3,progress:number) {
    this.sights.position.copy(p);this.sights.scale.setScalar(.3+1.7*(1-progress));this.sights.visible=true
  }
  hideScanLines() {this.sights.visible=false}
  stepWake(p:Vector3,dir:Vector3,long:boolean) {
    let i=0
    for(const e of this.entries){
      if(e.ring || e.life)continue
      this.spawn(e,p,long?.32:.22,1,.2,i%2?0xaff4ff:0xd3c6a2,.6)
      const side=i%2?1:-1
      e.mesh.position.x+=dir.z*.22*side;e.mesh.position.z-=dir.x*.22*side
      e.mesh.position.y+=i*.045
      e.vx=-dir.x*(2+i*.25);e.vz=-dir.z*(2+i*.25);e.vy=1.1
      if(++i===Math.min(6,this.limit))break
    }
  }
  markTarget(point?:Vector3) { this.scanPoint=point }
  private readonly shots = [this.shot]
  private readonly shotLives = new Float32Array(9)
  private shotCursor = 0
  private trickParticles?:{mesh:Points<BufferGeometry,PointsMaterial>; xyz:Float32Array; velocities:Float32Array;
    colors:Float32Array; lives:Float32Array; cursor:number}
  private trailLife = 0
  private trailing = false
  private trailCount = 0
  private trailSamples = new Float32Array(48)
  private trailPositions = new Float32Array(126)
  private trail: Mesh<BufferGeometry,MeshBasicMaterial>

  constructor(private readonly audio?: BattleAudio) {
    this.sights.geometry.setAttribute('position',new BufferAttribute(new Float32Array([-1,0,0,-.4,0,0,1,0,0,.4,0,0,0,1,0,0,.4,0,0,-1,0,0,-.4,0,0,0,0,1,0,0,.4]),3))
    this.sights.visible=false;this.root.add(this.sights)
    this.scanMark.className='sniper-target-mark';this.scanMark.hidden=true;this.parent.append(this.scanMark)
    const ribbon = new BufferGeometry()
    ribbon.setAttribute('position',new BufferAttribute(this.trailPositions,3))
    this.trail = new Mesh(ribbon,new MeshBasicMaterial({transparent:true,opacity:0,side:DoubleSide,depthWrite:false,toneMapped:false}))
    this.trail.visible=false; this.trail.frustumCulled=false; this.trail.renderOrder=4
    this.shot.visible=false
    const helix=new Float32Array(65*3)
    for(let i=0;i<=64;i++){
      const t=i/64,r=Math.sin(Math.PI*t)*.11
      helix[i*3]=Math.cos(t*Math.PI*10)*r;helix[i*3+1]=t;helix[i*3+2]=Math.sin(t*Math.PI*10)*r
    }
    this.spiral.geometry.setAttribute('position',new BufferAttribute(helix,3));this.spiral.visible=false
    this.root.add(this.trail,this.shot,this.spiral)
    for(let i=1;i<this.shotLives.length;i++) {
      const tracer=new Mesh(this.shot.geometry,this.shot.material.clone())
      tracer.visible=false
      this.shots.push(tracer); this.root.add(tracer)
    }
    const ring = new RingGeometry(.90,1,48).rotateX(-Math.PI/2)
    const spark = new SphereGeometry(.055,5,3)
    for (let i = 0; i < 58; i++) {
      const isRing = i < 13
      const mat = new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })
      const mesh = new Mesh(isRing ? ring : spark,mat)
      mesh.visible = false; mesh.renderOrder = 3
      this.root.add(mesh)
      this.entries.push({ mesh, life: 0, total: 0, size: 0, end: 0, strength: 0, vx: 0, vy: 0, vz: 0, ring: isRing })
    }
    for (let i = 0; i < 14; i++) {
      const node = document.createElement('span')
      node.hidden = true; this.parent.append(node)
      this.numbers.push({node,p:new Vector3(),life:0})
    }
  }
  private projectEffect?: (p:Vector3)=>Vector3
  private effectVisible(p:Vector3) {
    if(!this.projectEffect) return true
    const v=this.projectEffect(this.screen.copy(p))
    return v.z>=-1 && v.z<=1 && Math.abs(v.x)<1.25 && Math.abs(v.y)<1.25
  }
  gatherScythe(move:Branch,p:Vector3,a:Vector3,b:Vector3,phase:number) {
    if(this.effectVisible(a)) this.reaperEffects.gather(move,p,a,b,phase)
  }
  private scytheFx?:ReaperEffects
  private get reaperEffects() {
    if(!this.scytheFx) { this.scytheFx=new ReaperEffects();this.root.add(this.scytheFx.root) }
    return this.scytheFx
  }
  shadowEcho(p:Vector3,yaw:number) { if(this.effectVisible(p)) this.reaperEffects.echo(p,yaw) }
  reaperImpact(move:Branch,p:Vector3,player:Vector3,stacks:number) {
    if(this.effectVisible(p)) this.reaperEffects.impact(move,p,player,stacks,this.limit)
    if(move==='burial') this.sound(stacks>=3?'crystal-burst':'magic-hit',p,.40+.13*stacks)
  }
  blade(a: Vector3, b: Vector3, charged: boolean, color=charged?0xffb756:0xe7f9dc, inset=.27) {
    if (!this.trailing) this.trailCount=0
    this.trailing=true
    const samples=this.trailSamples
    samples.copyWithin(6,0,42)
    samples[0]=a.x+(b.x-a.x)*inset
    samples[1]=a.y+(b.y-a.y)*inset
    samples[2]=a.z+(b.z-a.z)*inset
    samples[3]=b.x; samples[4]=b.y; samples[5]=b.z
    this.trailCount=Math.min(8,this.trailCount+1)
    let offset=0
    for (let i=0;i<this.trailCount-1;i++) {
      for (const index of [i*6,i*6+3,i*6+6,i*6+6,i*6+3,i*6+9]) {
        this.trailPositions[offset++]=samples[index]
        this.trailPositions[offset++]=samples[index+1]
        this.trailPositions[offset++]=samples[index+2]
      }
    }
    this.trail.geometry.setDrawRange(0,offset/3)
    this.trail.geometry.attributes.position.needsUpdate=true
    this.trail.material.color.setHex(color)
    this.trailLife=.118
  }
  pellet(start:Vector3,end:Vector3,heavy:boolean,color=heavy?0xffb539:0xfcebba,volley=false) {
    const span=this.shotDirection.subVectors(end,start)
    this.spiral.visible=false
    const idx=volley?1+(this.shotCursor++ % (this.limit<=8?5:this.shots.length-1)):0
    const shot=this.shots[idx]
    this.shotLives[idx]=.13
    shot.visible=true
    shot.material.color.setHex(color)
    shot.material.opacity=.78
    shot.position.copy(start).lerp(end,.5)
    const radius=heavy ? .053 : .027
    shot.scale.set(radius,span.length(),radius)
    shot.quaternion.setFromUnitVectors(this.shotAxis,span.normalize())
  }
  spiralShot(start:Vector3,end:Vector3) {
    this.spiral.position.copy(start);this.spiral.scale.set(1,start.distanceTo(end),1)
    this.spiral.quaternion.copy(this.shot.quaternion);this.spiral.visible=true
  }
  endBlade() { this.trailing=false }
  ring(p: Vector3, from: number, to: number, life: number, color: number, opacity = .79) {
    const item = this.entries.find(e => e.ring && !e.life)
    if (!item) return
    this.spawn(item,p,life,from,to,color,opacity)
    item.mesh.position.y += .055
  }
  burst(p: Vector3,color: number,heavy: boolean,spread=1) {
    let count = Math.min(heavy ? 14 : 8,this.limit)
    for (const e of this.entries) {
      if (e.ring || e.life || count <= 0) continue
      count--
      this.spawn(e,p,.28+Math.random()*.25,heavy ? 2 : 1.3,.3,color,.93)
      e.vx = (Math.random()-.5)*8*spread; e.vy = 1+Math.random()*4; e.vz = (Math.random()-.5)*8*spread
    }
  }
  // Decorative particles have their own fixed pool and never draw from the AI's random stream.
  trickDust(point:Vector3,color:number,scale:number) {
    if(!this.trickParticles) {
      const xyz=new Float32Array(72), velocities=new Float32Array(72), colors=new Float32Array(72)
      const geometry=new BufferGeometry()
      xyz.fill(-1000)
      geometry.setAttribute('position',new BufferAttribute(xyz,3))
      geometry.setAttribute('color',new BufferAttribute(colors,3))
      const mesh=new Points(geometry,new PointsMaterial({vertexColors:true,size:.075,transparent:true,opacity:.78,depthWrite:false}))
      mesh.frustumCulled=false; this.root.add(mesh)
      this.trickParticles={mesh,xyz,velocities,colors,lives:new Float32Array(24),cursor:0}
    }
    const pool=this.trickParticles
    for(let j=0;j<Math.min(this.limit,8);j++) {
      const i=pool.cursor++%24, k=i*3, a=i*2.39996
      pool.xyz[k]=point.x;pool.xyz[k+1]=point.y+.05;pool.xyz[k+2]=point.z
      pool.velocities[k]=Math.cos(a)*scale;pool.velocities[k+1]=scale*(.7+(i%4)*.32);pool.velocities[k+2]=Math.sin(a)*scale
      pool.colors[k]=(color>>16)/255;pool.colors[k+1]=(color>>8&255)/255;pool.colors[k+2]=(color&255)/255
      pool.lives[i]=.15+.04*(i%5)
    }
    pool.mesh.visible=true
    pool.mesh.geometry.attributes.color.needsUpdate=true
    pool.mesh.geometry.attributes.position.needsUpdate=true
  }
  mote(from:Vector3,to:Vector3,color:number,life:number,size:number) {
    const e=this.entries.find(item=>!item.ring && !item.life)
    if(!e)return
    this.spawn(e,from,life,size,.20,color,.72)
    e.vx=(to.x-from.x)/life;e.vz=(to.z-from.z)/life
    e.vy=(to.y-from.y)/life+4.5*life
  }
  sound(cue: SoundCue, point: Vector3, intensity = 1) { this.audio?.play(cue,point,intensity) }

  hit(p: Vector3, value: number, caption: string, color: number, heavy: boolean, playerHit: boolean,
      cue: SoundCue = playerHit ? 'hit-player' : 'hit-flesh') {
    this.sound(cue,p,heavy ? 1 : .79)
    this.burst(p,color,heavy)
    this.showNumber(p,String(value),caption,playerHit ? 'hurt-number' : heavy ? 'heavy-number' : '')
    this.shake = Math.max(this.shake,heavy ? .32 : .14)
    this.hitstop = Math.max(this.hitstop,heavy ? .082 : .042)
  }

  damageTick(position:Vector3,value:number,label:string) { this.showNumber(position,String(value),label,'',.42) }

  miss(position:Vector3,label:string) { this.showNumber(position,'MISS',label,'',.4) }

  heal(position:Vector3,value:number) {
    this.ring(position,.45,1.55,.55,0x81f0a6)
    this.burst(position,0x81f0a6,false,.32)
    this.showNumber(position,`+${value}`,'回復','heal-number',1.55)
  }

  private showNumber(p:Vector3,value:string,caption:string,className:string,height=0) {
    const number = this.numbers.find(n => !n.life) ?? this.numbers[0]
    number.p.copy(p); number.life = .88
    number.p.y+=height
    number.node.textContent = value
    if (caption) {
      const label = document.createElement('small')
      label.textContent = caption; number.node.append(label)
    }
    number.node.className = className
  }
  private spawn(e: Fx,p: Vector3,life: number,from: number,to: number,color: number,opacity: number) {
    e.life=e.total=life; e.size=from; e.end=to; e.strength=opacity
    e.mesh.material.color.setHex(color)
    e.mesh.material.opacity=opacity; e.mesh.visible=true
    e.mesh.position.copy(p); e.mesh.scale.setScalar(from)
  }
  update(dt: number, project: (p: Vector3) => Vector3) {
    this.projectEffect=project
    this.scytheFx?.update(dt)
    if(this.scanPoint) {
      const point=project(this.screen.copy(this.scanPoint))
      this.scanMark.hidden=point.z < -1 || point.z > 1 || Math.abs(point.x)>1 || Math.abs(point.y)>1
      this.scanMark.style.left=((point.x*.5+.5)*100)+'%'
      this.scanMark.style.top=((.5-point.y*.5)*100)+'%'
    } else this.scanMark.hidden=true
    this.spiral.visible &&= this.shotLives[0]>dt
    const dust=this.trickParticles
    if(dust?.mesh.visible) {
      let live=false
      for(let i=0;i<dust.lives.length;i++) {
        if(!dust.lives[i]) continue
        const k=i*3
        dust.lives[i]=Math.max(0,dust.lives[i]-dt)
        if(!dust.lives[i]) { dust.xyz[k+1]=-1000;continue }
        live=true
        dust.xyz[k]+=dt*dust.velocities[k];dust.xyz[k+1]+=dt*dust.velocities[k+1];dust.xyz[k+2]+=dt*dust.velocities[k+2]
        dust.velocities[k+1]-=dt*5
      }
      dust.mesh.visible=live;dust.mesh.geometry.attributes.position.needsUpdate=true
    }
    for(let i=0;i<this.shots.length;i++) {
      if(!this.shotLives[i]) continue
      const life=this.shotLives[i]=Math.max(0,this.shotLives[i]-dt)
      this.shots[i].visible=life>0
      this.shots[i].material.opacity=life*6
    }
    this.trailLife=Math.max(0,this.trailLife-dt)
    this.trail.visible=this.trailLife>0 && this.trailCount>1
    this.trail.material.opacity=this.trailLife*4.4
    for (const e of this.entries) {
      if (!e.life) continue
      e.life = Math.max(0,e.life-dt)
      e.mesh.visible = e.life > 0
      const t = 1-e.life/e.total
      e.mesh.scale.setScalar(e.size+(e.end-e.size)*t)
      e.mesh.material.opacity = e.strength*(1-t*t)
      if (!e.ring) {
        e.mesh.position.x += e.vx*dt; e.mesh.position.y += e.vy*dt; e.mesh.position.z += e.vz*dt; e.vy -= 9*dt
      }
    }
    for (const n of this.numbers) {
      if (!n.life) continue
      n.life = Math.max(0,n.life-dt)
      this.screen.copy(n.p).y += (1-n.life)*.94
      const screen = project(this.screen)
      n.node.hidden = !n.life || screen.z < -1 || screen.z > 1 || Math.abs(screen.x) > 1.05 || Math.abs(screen.y) > 1.05
      n.node.style.left = `${(screen.x*.5+.5)*100}%`
      n.node.style.top = `${(.5-screen.y*.5)*100}%`
      n.node.style.opacity = String(clamp(n.life*3,0,1))
    }
    this.shake = Math.max(0,this.shake-dt*1.35)
  }
  clear() {
    this.scytheFx?.clear()
    this.sights.visible=false;this.scanPoint=undefined;this.scanMark.hidden=true
    this.hitstop = this.shake = this.trailLife = 0
    if(this.trickParticles) {
      this.trickParticles.lives.fill(0);this.trickParticles.xyz.fill(-1000);this.trickParticles.mesh.visible=false
    }
    this.spiral.visible=false; this.shotLives.fill(0); for(const shot of this.shots) shot.visible=false
    this.trailing=this.trail.visible=false
    for (const e of this.entries) { e.life=0; e.mesh.visible=false }
    for (const n of this.numbers) { n.life=0; n.node.hidden=true }
  }
}
