import { BufferGeometry, InstancedMesh, Material, Object3D, Skeleton, SkinnedMesh, Texture } from 'three'

/** Only use for exclusive scene trees. Models that share one pack are collected together. */
export function releaseRenderTrees(roots:Iterable<Object3D>) {
  const geometries=new Set<BufferGeometry>(),materials=new Set<Material>(),textures=new Set<Texture>()
  const skeletons=new Set<Skeleton>()
  const instanced=new Set<InstancedMesh>()
  const findTexture=(value:unknown)=>{if(value instanceof Texture)textures.add(value)}
  for(const root of roots) root.traverse(node=>{
    const mesh=node as Object3D & {geometry?:BufferGeometry;material?:Material|Material[]}
    if(mesh.geometry instanceof BufferGeometry)geometries.add(mesh.geometry)
    if(mesh.material)for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
      if(materials.has(m))continue
      materials.add(m)
      for(const value of Object.values(m))findTexture(value)
      for(const value of Object.values(m.userData))findTexture(value)
      const uniforms=(m as Material & {uniforms?:Record<string,{value:unknown}>}).uniforms
      if(uniforms)for(const {value} of Object.values(uniforms))findTexture(value)
    }
    if(node instanceof SkinnedMesh)skeletons.add(node.skeleton)
    if(node instanceof InstancedMesh)instanced.add(node)
  })
  for(const root of roots)root.removeFromParent()
  for(const skeleton of skeletons)skeleton.dispose()
  for(const m of instanced)m.dispose()
  for(const m of materials)m.dispose()
  for(const g of geometries)g.dispose()
  const images=new Set<ImageBitmap>()
  for(const t of textures){
    if(typeof ImageBitmap!=='undefined'&&t.image instanceof ImageBitmap)images.add(t.image)
    t.dispose()
  }
  for(const image of images)image.close()
}
