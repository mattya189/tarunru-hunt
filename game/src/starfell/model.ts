import { Color, Mesh, MeshStandardMaterial, type Group } from 'three'
import { clamp, smooth } from '../math'

export function prepareStarfellSkin(asset:Group) {
  const shadow = new Color(0x150b27)
  const lit = new Color(0x765185)
  const scar = new Color(0xbe145b)
  const pupil = new Color(0xff3e63)
  const pigment = new Color()
  asset.traverse(object=>{
    if(!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return
    const position=object.geometry.getAttribute('position')
    const colors=object.geometry.getAttribute('color')
    if(!colors) return
    for(let i=0;i<colors.count;i++) {
      const brightness=colors.getX(i)*.25+colors.getY(i)*.64+colors.getZ(i)*.11
      const x=Math.abs(position.getX(i)), y=position.getY(i), z=position.getZ(i)
      const skinLight=clamp((brightness-.051)*1.48,.045,.94)
      pigment.copy(shadow).lerp(lit,skinLight)
      // The markings follow the existing facial and forearm surfaces and skinning.
      const eye=smooth(1-Math.hypot((x-.29)/.13,(y-2.26)/.065))*smooth((z-.60)/.16)
      const slash=Math.min(...[1.02,1.22,1.42].map(level=>Math.abs(y-level+.29*(x-1))))
      const arm=smooth((x-.68)/.31)*smooth((z-.32)/.28)*smooth((.082-slash)/.065)
      pigment.lerp(scar,arm*.88).lerp(pupil,eye)
      colors.setXYZ(i,pigment.r,pigment.g,pigment.b)
    }
    colors.needsUpdate=true
    object.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float markings = smoothstep(0.14, 0.55, diffuseColor.r - diffuseColor.b);
        totalEmissiveRadiance += vec3(0.76, 0.008, 0.12) * markings;
      `)
    }
  })
}
