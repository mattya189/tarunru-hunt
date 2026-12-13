import { BufferAttribute, Mesh, type BufferGeometry, type Object3D } from 'three'

// These assets are bundled against the original glTF topology. Only draw indices
// change: vertex attributes, transforms and the contact/hurtbox solver are untouched.
const paths=new Set(['models/kabamagia/kabamagia.glb','models/wanda/monarch.glb','models/tripolitics/model.glb','models/bird-d/model.glb'])
type Entry={index:BufferAttribute;max:number}
type Bindings=Map<BufferGeometry,{original:BufferAttribute;draw:BufferAttribute;compact:BufferAttribute;count:number}>
const tables=new Map<string,Promise<Map<string,Entry>|undefined>>()
function load(path:string) {
  let pending=tables.get(path)
  if(!pending){
    pending=fetch(import.meta.env.BASE_URL+path.replace(/\.glb$/,'.minimum.bin')).then(async response=>{
      if(!response.ok)return
      const bytes=await response.arrayBuffer(),r=new DataView(bytes)
      if(r.getUint32(0)!==0x4c494458)return
      let offset=8
      const map=new Map<string,Entry>()
      for(let i=0;i<r.getUint32(4,true);i++){
        const mesh=r.getUint16(offset,true),primitive=r.getUint8(offset+2),width=r.getUint8(offset+3),n=r.getUint32(offset+4,true)
        offset+=8
        if(!n||n%3||(width!==2&&width!==4)||offset+n*width>bytes.byteLength)return
        const values=width===2?new Uint16Array(n):new Uint32Array(n)
        let max=0
        for(let j=0;j<n;j++){
          const v=width===2?r.getUint16(offset+j*width,true):r.getUint32(offset+j*width,true)
          max=Math.max(max,values[j]=v)
        }
        map.set(mesh+':'+primitive,{index:new BufferAttribute(values,1),max})
        offset+=n*width
      }
      return map
    }).catch(()=>undefined)
    tables.set(path,pending)
  }
  return pending
}
export function retainDrawPositions(path:string,root:Object3D,lookup:(node:Object3D)=>{meshes?:number;primitives?:number}|undefined) {
  if(!paths.has(path))return
  const geometries=new Map<BufferGeometry,string>()
  root.traverse(node=>{
    if(node instanceof Mesh&&node.geometry.index){
      const mapping=lookup(node)
      if(mapping?.meshes!==undefined&&mapping.primitives!==undefined)
        geometries.set(node.geometry,mapping.meshes+':'+mapping.primitives)
    }
  })
  let bindings:Bindings|undefined
  const swap=(enabled:boolean)=>{
    if(!bindings)return
    for(const [g,p] of bindings){
      p.draw.array.set((enabled?p.compact:p.original).array)
      p.draw.needsUpdate=true
      g.setDrawRange(0,enabled?p.compact.count:p.count)
    }
  }
  let retired=false,minimum=false
  return {
    use(enabled:boolean){
      if(retired||minimum===enabled)return
      minimum=enabled
      if(bindings)swap(enabled)
      else if(enabled)void load(path).then(map=>{
        if(!map||retired||!minimum||bindings)return
        bindings=new Map()
        for(const [geometry,key] of geometries){
          const entry=map.get(key)
          if(!entry||!geometry.index||entry.max>=geometry.attributes.position.count||entry.index.count>=geometry.index.count)continue
          // A single per-instance GPU index buffer serves both quality modes.
          const original=geometry.index,draw=original.clone(),count=geometry.drawRange.count
          geometry.dispose()
          geometry.setIndex(draw)
          bindings.set(geometry,{original,draw,compact:entry.index,count})
        }
        swap(true)
      })
    },
    dispose(){
      retired=true
      bindings?.clear();geometries.clear()
    },
  }
}
