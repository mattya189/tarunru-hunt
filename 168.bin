import { DoubleSide, MeshBasicMaterial, PlaneGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Crossed veils preserve the volume from either side while seven simultaneous impacts share one draw call.
export function fireVeil(){
  const a=new PlaneGeometry(1,1),b=a.clone().rotateY(Math.PI/2)
  const geometry=mergeGeometries([a,b])!;a.dispose();b.dispose()
  const material=new MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,toneMapped:false,side:DoubleSide})
  const clock={value:0}
  material.onBeforeCompile=s=>{
    s.uniforms.ghostTime=clock
    s.vertexShader='varying vec2 flameUv; varying float seed;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      flameUv=uv;seed=instanceMatrix[3].x*.91+instanceMatrix[3].z*.53;`)
    s.fragmentShader='varying vec2 flameUv; varying float seed;uniform float ghostTime;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float y=flameUv.y;
      float twist=sin(y*7.1-ghostTime*6.+seed)*.105*y+sin(y*12.+ghostTime*4.+seed)*.042;
      float x=abs(flameUv.x-.5-twist);
      float ridge=.37*pow(max(.001,1.-y),.57)*(.88+.12*sin(9.*y-ghostTime*7.+seed));
      float body=(1.-smoothstep(ridge-.035,ridge+.05,x))*smoothstep(0.,.10,y);
      if(body<.022)discard;
      float core=(1.-smoothstep(.0,.25,x))*(1.-y);
      diffuseColor.rgb=mix(vec3(.42,.055,.60),vec3(.92,.13,.27),min(1.,core*1.2));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.58,.17),pow(core,2.7));
      diffuseColor.a=body*(.88-.26*y);`)
  }
  return {geometry,material,clock}
}
