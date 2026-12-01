import { BoxGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type HandPose = { pitch?: number; bank?: number; lift?: number; curl?: number; sweep?: number }

export function prepareGaldhand(asset: Group) {
  const palm = new Group()
  const geometry = new Group()
  palm.position.y = 1.65
  geometry.position.y = -palm.position.y
  for (const part of [...asset.children]) geometry.add(part)
  palm.add(geometry)
  asset.add(palm)

  function anchor(name: string, x: number, y: number, z: number) {
    const part = new Object3D()
    part.name = name
    part.position.set(x,y,z)
    geometry.add(part)
  }
  anchor('GaldhandPalm',.08,1.94,.24)
  anchor('GaldhandCrystal',-.13,.52,-.1)
  anchor('GaldhandFingers',.19,3.04,.02)

  function light(mesh: Mesh | undefined) {
    if (!(mesh?.material instanceof MeshStandardMaterial)) return
    const material = mesh.material = mesh.material.clone()
    material.emissiveMap = null
    material.emissive.setHex(0x9c48ff)
    material.emissiveIntensity = 0
    return material
  }

  const originalParts = [...geometry.children]
  const glasses = originalParts.filter((node): node is Mesh => /spectacle/i.test(node.name) && node instanceof Mesh).map(light)
  const digitNodes = [
    originalParts.find(node => /^Index.*obsidian.*claw/i.test(node.name)),
    originalParts.find(node => /^Middle.*obsidian.*claw/i.test(node.name)),
  ]
  function lightMaterial(part: Object3D | undefined, materialPattern: RegExp) {
    const lights = []
    for (const object of part ? [part,...part.children] : []) {
      if (object instanceof Mesh && object.material instanceof MeshStandardMaterial && materialPattern.test(object.material.name)) {
        const material = light(object)
        if (material) lights.push(material)
      }
    }
    return lights
  }
  const crystals = lightMaterial(originalParts.find(node => /faceted.*purple.*core/i.test(node.name)),/^Violet/)
  const clawLights = digitNodes.map(node => lightMaterial(node,/^Obsidian/))
  const fracture = [
    [-.26,.63,.29,.62],[-.22,.49,.295,-.62],[-.21,.35,.276,.72],[-.04,.52,.285,1.30],
  ].map(([x,y,z,angle]) => new BoxGeometry(.025,.19,.025)
    .applyMatrix4(new Matrix4().makeRotationZ(angle).setPosition(x,y,z)))
  const breakLines = new Mesh(mergeGeometries(fracture),new MeshStandardMaterial({
    color: 0xd7a4ff, emissive: 0xb953ff, emissiveIntensity: 1.4,
  }))
  for (const bar of fracture) bar.dispose()
  breakLines.visible = false
  geometry.add(breakLines)
  const tips = digitNodes.map((digit,index) => {
    if (!digit) return
    const pivot = new Group()
    pivot.position.set(index ? .34 : -.79,index ? 3.52 : 3.36,.06)
    geometry.add(pivot)
    pivot.attach(digit)
    return pivot
  })

  return {
    pivots: [palm,...tips.filter((tip): tip is Group => !!tip)],
    pose({ pitch = 0, bank = 0, curl = 0, sweep = 0 }: HandPose) {
      palm.rotation.set(pitch,0,bank,'YXZ')
      tips.forEach((tip,index) => {
        if (tip) tip.rotation.x = curl + (index ? -sweep : sweep)
      })
    },
    glow(signal: number, charge: number, cracks: number) {
      for (const material of glasses) if (material) {
        material.emissive.setHex(signal)
        material.emissiveIntensity = signal ? 1.8 : 0
      }
      breakLines.visible = cracks>0
      for (const crystal of crystals) crystal.emissiveIntensity = cracks === 2 ? 1.65 : cracks ? .72 : .10
      clawLights.forEach((lights,index) => {
        for (const material of lights) material.emissiveIntensity = charge > index ? 1.35 : 0
      })
    },
  }
}
