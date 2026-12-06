import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, Color, DynamicDrawUsage, Group, InstancedMesh, IcosahedronGeometry, PointLight, ShaderMaterial, Object3D, Vector3 } from 'three'

// A single draw call for the live cores, curling flames, sparks and grounded eruptions.
export class FlareFire {
  readonly root = new Group()
  private material=new ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false,
    uniforms:{time:{value:0}},
    vertexShader:`
      uniform float time;
      varying vec3 surface;
      varying vec3 flameColor;
      varying float phase;
      void main(){
        surface=position;
        #ifdef USE_INSTANCING_COLOR
          flameColor=instanceColor;
        #else
          flameColor=vec3(1.);
        #endif
        float h=position.y*.5+.5;
        phase=dot(instanceMatrix[3].xz,vec2(2.37,3.81))+time*5.;
        vec3 p=position;
        p.xz*=1.-.48*h*h;
        p.xz+=vec2(sin(phase+h*4.),cos(phase-h*3.))*.20*h*h;
        p.y+=h*h*h*.24;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 surface;
      varying vec3 flameColor;
      varying float phase;
      void main(){
        float h=clamp(surface.y*.5+.5,0.,1.);
        float flow=.5+.5*sin(surface.x*5.+surface.z*6.+h*7.-phase*1.6);
        float core=(1.-h)*(.55+.45*flow);
        vec3 outer=mix(vec3(.43,.029,.008),flameColor,.60);
        vec3 color=mix(outer,mix(flameColor,vec3(1.,.83,.48),.62),core);
        float alpha=(.18+.28*flow)*(.88-.50*h);
        gl_FragColor=vec4(color,alpha);
        #include <colorspace_fragment>
      }`,
  })
  private mesh=new InstancedMesh(new IcosahedronGeometry(1,1),this.material,384)
  private seal=new LineSegments(new BufferGeometry(),new LineBasicMaterial({color:0xffbd68,transparent:true,opacity:.56,depthWrite:false,toneMapped:false}))
  private light=new PointLight(0xffa051,0,6,2)
  private lit=false
  private transform = new Object3D()
  private color = new Color()
  private count = 0
  private bursts = Array.from({length:8},()=>({p:new Vector3(),age:2,size:0,columns:false}))
  private cursor = 0
  constructor() {
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled=false
    this.mesh.count=0
    const lines:number[]=[]
    const polar=(a:number,r:number)=>[Math.cos(a)*r,0,Math.sin(a)*r]
    for(let i=0;i<64;i++){
      const a=i*Math.PI/32,b=(i+1)*Math.PI/32
      lines.push(...polar(a,1),...polar(b,1),...polar(a,.83),...polar(b,.83))
      if(i%8===0)lines.push(...polar(a-.06,.87),...polar(a,.98),...polar(a,.98),...polar(a+.06,.87))
    }
    this.seal.geometry.setAttribute('position',new Float32BufferAttribute(lines,3))
    this.seal.visible=false
    this.root.add(this.mesh,this.seal)
  }
  dispose(){
    this.root.removeFromParent();this.mesh.dispose()
    this.mesh.geometry.dispose();this.mesh.material.dispose()
    this.seal.geometry.dispose();this.seal.material.dispose()
  }
  clear() { this.light.intensity=0;this.seal.visible=false;this.count=this.mesh.count=0; for(const b of this.bursts)b.age=2 }
  startFrame(lit=false) {
    this.count=0;this.seal.visible=false
    if(lit===this.lit)return
    this.lit=lit
    if(lit)this.root.add(this.light)
    else {this.light.intensity=0;this.light.removeFromParent()}
  }
  gather(p:Vector3,hand:Vector3,t:number,release:number,radius:number,tier:number){
    const u=Math.min(1,t/release)
    this.seal.visible=true;this.seal.position.copy(p).y+=.065
    this.seal.rotation.y=t*(tier===3?1.4:-1)
    this.seal.scale.setScalar(radius*(.32+.58*u*u))
    this.seal.material.opacity=.23+.37*u
    const n=tier*5
    for(let i=0;i<n;i++){
      const f=(i/n+t*1.5)%1,a=i*2.4+t*5
      const r=radius*(1-f)*.72
      this.flame(hand.x+Math.cos(a)*r,p.y+.14+(hand.y-p.y)*f,hand.z+Math.sin(a)*r,.035+.04*f,.068+.09*f,f>.65?0xffdd82:0xff7628)
    }
  }
  flame(x:number,y:number,z:number,w:number,h:number,color:number,tilt=0) {
    if(this.count>=384 || w<=.001)return
    const t=this.transform
    t.position.set(x,y,z);t.scale.set(w,h,w);t.rotation.set(tilt,0,tilt*.45);t.updateMatrix()
    this.mesh.setMatrixAt(this.count,t.matrix)
    this.mesh.setColorAt(this.count++,this.color.setHex(color))
  }
  orb(p:Vector3,r:number,t:number,side:number,dir?:Vector3) {
    if(r<=0)return
    this.flame(p.x,p.y,p.z,r*.77,r*.84,0xffeed0)
    for(let i=0;i<12;i++){
      const u=i/12,a=t*18*side+i*2.40
      const back=dir?r*(.5+u*4):0,rad=r*(1.08-u*.65)
      const x=p.x-(dir?.x??0)*back+Math.cos(a)*rad
      const z=p.z-(dir?.z??0)*back+Math.sin(a)*rad
      const y=p.y-(dir?.y??0)*back+Math.sin(a*1.5)*rad*.8
      this.flame(x,y,z,r*(.45-.26*u),r*(.77-.44*u),i%3===0?0xffdb69:side<0?0xfc442d:0xff8624,Math.sin(a))
    }
  }
  erupt(p:Vector3,size:number,columns=false) {
    const b=this.bursts[this.cursor++%this.bursts.length]
    b.p.copy(p);b.age=0;b.size=size;b.columns=columns
    if(this.lit){
      const intensity=Math.min(14,size*(columns?3.1:1.6))
      if(intensity>=this.light.intensity){
        this.light.position.copy(p);this.light.position.y+=columns?.68:.12
        this.light.intensity=intensity
      }
    }
  }
  finishFrame(dt:number) {
    this.light.intensity*=Math.exp(-dt*10)
    this.material.uniforms.time.value+=dt
    for(const b of this.bursts){
      b.age+=dt
      const u=b.age/(b.columns?.68:.36)
      if(u>=1)continue
      const n=b.columns?19:8
      for(let i=0;i<n;i++){
        const a=i*2.4+u*.6,dist=b.size*Math.sqrt(i/n)*(.2+.78*u)
        const v=Math.sin(Math.PI*Math.sqrt(u))*(1-u*.35)
        const w=(.09+.14*(1-i/n))*b.size*v
        const h=w*(b.columns?3.45:1.6)
        const x=b.p.x+Math.cos(a)*dist,z=b.p.z+Math.sin(a)*dist
        this.flame(x,b.p.y+h*.7+u*.24,z,w,h,i%3===0?0xffdf84:0xff6330,Math.sin(a)*.24)
        if(b.columns && i%3===0){
          this.flame(x,b.p.y+h*.38,z,w*.32,h*.6,0xffedac)
          this.flame(x+Math.sin(a)*u*.4,b.p.y+h+u*1.8,z,.045*(1-u),.11*(1-u),0xffac42)
        }
      }
    }
    this.mesh.count=this.count
    if(this.count){this.mesh.instanceMatrix.needsUpdate=true;this.mesh.instanceColor!.needsUpdate=true}
  }
}
