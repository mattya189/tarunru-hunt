import { Bone, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Skeleton, SkinnedMesh, Uint16BufferAttribute } from 'three'
import { smooth } from '../math'

export interface HippoPose {
  pitch?: number
  bank?: number
  crouch?: number
  head?: number
  jaw?: number
  gait?: number
  stride?: number
  paw?: number
  foreL?: number
  foreR?: number
  tuck?: number
  turn?: number
}

export function prepareKabamagia(scene: Group) {
  const model = scene.children[0]
  const parts = [...model.children]
  const joint = (name: string, x: number, y: number, z: number, parent = model) => {
    const bone = new Bone()
    bone.name = 'Kabamagia' + name
    bone.position.set(x, y, z)
    parent.add(bone)
    return bone
  }
  const body = joint('Body', 0, 1.85, 0)
  const head = joint('Head', 0, .27, 1.05, body)
  const jaw = joint('Jaw', 0, -.37, .33, head)
  joint('Mouth', 0, -.10, 2.08, head)
  const legs = [
    joint('ForeL', -.98, -.58, .38, body), joint('ForeR', .98, -.58, .38, body),
    joint('RearL', -.98, -.58, -2.04, body), joint('RearR', .98, -.58, -2.04, body),
  ]
  const tail = joint('Tail', 0, .42, -3.51, body)
  scene.updateMatrixWorld(true)
  const skeleton = new Skeleton([body, head, jaw, ...legs, tail])
  const skin = (mesh: Mesh) => {
    const geometry = mesh.geometry
    const points = geometry.attributes.position
    const indices: number[] = [], weights: number[] = []
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), y = points.getY(i), z = points.getZ(i)
      const fore = z > -1
      const legIndex = 3 + (fore ? 0 : 2) + (x > 0 ? 1 : 0)
      const hips = fore ? 1 - smooth((z - .64) / .88) : smooth((z + 3.40) / .70)
      const leg = hips * (1 - smooth((y - .32) / 1.24)) * smooth((Math.abs(x) - .34) / .36)
      const neck = smooth((z - .04) / .92)
      const lower = (1 - smooth((y - 1.3) / .56)) * smooth((z - .88) / .85)
      const headWeight = (1 - leg) * neck
      indices.push(0, 1, 2, legIndex)
      weights.push(1 - leg - headWeight, headWeight * (1 - lower), headWeight * lower, leg)
    }
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4))
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
    const skinned = new SkinnedMesh(geometry, mesh.material)
    skinned.name = mesh.name
    model.add(skinned)
    skinned.updateMatrixWorld(true)
    skinned.bind(skeleton)
    mesh.removeFromParent()
  }
  const materialMatching = (node: Mesh, name: RegExp) => {
    const materials = Array.isArray(node.material) ? node.material : [node.material]
    return materials.find((mat): mat is MeshStandardMaterial => mat instanceof MeshStandardMaterial && name.test(mat.name))
  }
  let hide: MeshStandardMaterial | undefined
  let eyes: MeshStandardMaterial | undefined
  for (const part of parts) {
    if (/^(Hippo|Feet)/i.test(part.name)) {
      const meshes: Mesh[] = []
      part.traverse(node => { if (node instanceof Mesh) meshes.push(node) })
      for (const mesh of meshes) {
        hide ??= materialMatching(mesh, /mottled/i)
        skin(mesh)
      }
      part.removeFromParent()
    } else {
      if (/dark.*brown.*human/i.test(part.name)) part.traverse(node => {
        if (node instanceof Mesh) eyes ??= materialMatching(node, /iris/i)
      })
      const parent = /^Tail/.test(part.name) ? tail : /^Tongue/.test(part.name) ? jaw : head
      parent.attach(part)
    }
  }
  return {
    pose(p: HippoPose) {
      const { pitch = 0, bank = 0, crouch = 0, head: nod = 0, jaw: gape = 0,
        gait = 0, stride = 0, paw = 0, turn = 0 } = p
      body.position.y = 1.85 + crouch
      body.rotation.set(pitch, 0, bank)
      head.rotation.set(nod, turn * .19, -bank * .075)
      jaw.rotation.x = -.19 - gape
      legs.forEach((leg, i) => {
        const phase = stride > .45 ? (i === 0 || i === 3 ? 0 : 1) : i % 2 + Math.floor(i / 2) * .5
        const cycle = gait + phase * Math.PI
        const reach=i===0 ? (p.foreL ?? 0) : i===1 ? (p.foreR ?? 0) : 0
        leg.rotation.x = Math.cos(cycle) * stride - (i < 2 ? paw : 0) - reach + (i>=2 ? (p.tuck ?? 0) : 0)
        leg.rotation.z = i < 2 ? (i===0 ? -1 : 1)*reach*.27 : 0
        leg.position.y = -.58 - crouch*.82 + Math.max(0, Math.sin(cycle)) * stride * .52 + (i < 2 ? paw * .17 : 0) + Math.max(0,reach)*.15
      })
      tail.rotation.y = Math.sin(gait * .65) * (.12 + stride * .3)
    },
    glow(power: number, enraged: boolean) {
      if (hide) {
        hide.emissive.setHex(0xc05b1e)
        hide.emissiveIntensity = power
      }
      if (eyes) {
        eyes.emissive.setHex(0x9d0a08)
        eyes.emissiveIntensity = enraged ? .64 : 0
      }
    },
  }
}
