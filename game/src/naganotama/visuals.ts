import {
  CircleGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  RingGeometry, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, Vector3,
} from 'three'
import { naganotama as config } from './combat'

export class NaganotamaModel {
  readonly root=new Group()
  private body=new Group()
  private lenses=new MeshStandardMaterial({color:0xcd7af1,emissive:0xe7adff,emissiveIntensity:1.3,transparent:true,opacity:0,depthWrite:false})
  private vent=new MeshStandardMaterial({color:0x332041,emissive:0xc54ffa,emissiveIntensity:.1})
  private time=0
  constructor() {
    const texture=new TextureLoader().load(import.meta.env.BASE_URL+'hunters/naganotama.jpg')
    texture.colorSpace=SRGBColorSpace
    const geo=new SphereGeometry(1,56,40)
    const points=geo.attributes.position
    const gaussian=(x:number,y:number,px:number,py:number,rx:number,ry:number)=>Math.exp(-(((x-px)/rx)**2+((y-py)/ry)**2))
    for(let i=0;i<points.count;i++){
      const x=points.getX(i),y=points.getY(i),z=points.getZ(i)
      const face=Math.max(0,z)
      const nose=.17*gaussian(x,y,-.06,-.14,.15,.22)
      const cheeks=.075*(gaussian(x,y,.38,-.25,.22,.25)+gaussian(x,y,-.38,-.25,.22,.25))
      const mouth=.045*gaussian(x,y,-.07,-.46,.29,.11)
      points.setXYZ(i,x*.80,y*.91,z*.67+face*(nose+cheeks+mouth))
    }
    geo.computeVertexNormals()
    const shell=new MeshStandardMaterial({roughness:.63,metalness:.04})
    shell.onBeforeCompile=shader=>{
      shader.uniforms.portrait={value:texture}
      shader.vertexShader='varying vec3 shellPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshellPoint=position;')
      shader.fragmentShader='uniform sampler2D portrait;\nvarying vec3 shellPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 p = shellPoint.xy;
        vec2 refUV = vec2(0.492 + p.x*.510, 0.519 + p.y*.434);
        vec3 face = texture2D(portrait, refUV).rgb;
        float mask = smoothstep(.20, .45, shellPoint.z);
        float seam = smoothstep(.90,.985, sin(36.*p.x+11.*p.y+cos(23.*shellPoint.z)*1.4+sin(31.*p.y)*.6));
        vec3 back = mix(vec3(.145,.091,.072), vec3(.045,.025,.029), seam*.42);
        back = mix(back,vec3(.025,.016,.020),smoothstep(.23,.77,p.y));
        diffuseColor.rgb *= mix(back,face,mask);
      `)
    }
    const skull=new Mesh(geo,shell)
    skull.castShadow=skull.receiveShadow=true
    this.root.add(this.body); this.body.add(skull)
    for (const x of [-.30,.22]) {
      const lens=new Mesh(new SphereGeometry(1,18,12),this.lenses)
      lens.position.set(x,.09,.63); lens.scale.set(.178,.084,.047); this.body.add(lens)
    }
    const casing=new MeshStandardMaterial({color:0x8a5a54,roughness:.71})
    for(const [x,y,z,r] of [[.57,.62,-.13,.105],[.73,.30,-.16,.139],[.77,-.03,-.17,.112]]){
      const mouth=new Group()
      mouth.position.set(x,y,z); mouth.rotation.set(-.21,.99,.24)
      const rim=new Mesh(new TorusGeometry(r,.044,10,22),casing)
      const core=new Mesh(new SphereGeometry(r*.83,14,8),this.vent)
      core.scale.z=.4; core.position.z=-.035; rim.castShadow=true
      mouth.add(rim,core); this.body.add(mouth)
    }
  }
  pose(dt:number,mode:'float'|'field'|'spent'|'beam'|'hurt',charge:number,movement:number){
    this.time+=dt
    const targetY=mode==='spent'?.87:1.27
    this.body.position.y+= (targetY+Math.sin(this.time*5)*.044*(mode==='spent'?0:1)-this.body.position.y)*Math.min(1,dt*19 || 1)
    this.body.rotation.x=(mode==='hurt'?-.20:mode==='spent'?.15:0)+Math.sin(this.time*5)*.015
    this.body.rotation.z=Math.sin(this.time*5)*.04*movement
    this.vent.emissiveIntensity=mode==='field'?1.25+.45*Math.sin(this.time*16):.08
    this.lenses.opacity=mode==='beam'?Math.min(.83,charge+.13):0
  }
}

export class NaganotamaField {
  readonly root=new Group()
  private readonly color=new Color(config.color)
  private readonly blast=new Color(config.blastColor)
  private fill=this.mesh(new CircleGeometry(1,64))
  private edge=this.mesh(new RingGeometry(.963,1,64))
  private warn=this.mesh(new RingGeometry(.978,1,64))
  constructor(){
    this.root.visible=false
    this.root.add(this.fill,this.edge,this.warn)
  }
  private mesh(geo:CircleGeometry|RingGeometry) {
    const mesh=new Mesh(geo.rotateX(-Math.PI/2),new MeshBasicMaterial({
      color:config.color,transparent:true,depthWrite:false,side:DoubleSide,toneMapped:false,
      polygonOffset:true,polygonOffsetFactor:-2,
    }))
    mesh.renderOrder=2
    return mesh
  }
  show(center:Vector3,radius:number,left:number){
    this.root.visible=true
    this.root.position.copy(center)
    this.root.position.y+=.10
    this.fill.scale.set(radius,1,radius)
    this.edge.scale.copy(this.fill.scale)
    this.warn.scale.set(config.blastRadius,1,config.blastRadius)
    this.warn.position.y=.025
    this.warn.visible=left<=config.warning+1e-8
    this.fill.material.opacity=.17+.04*Math.cos(left*16)
    this.edge.material.opacity=.9
    this.edge.material.color.copy(this.color).lerp(this.blast,this.warn.visible?.38:0)
    this.warn.material.color.copy(this.blast)
    this.warn.material.opacity=.40+(1-left)*.48
  }
  hide(){ this.root.visible=false }
  dispose(){
    this.root.removeFromParent()
    for(const mesh of [this.fill,this.edge,this.warn]){
      mesh.geometry.dispose(); mesh.material.dispose()
    }
  }
}
