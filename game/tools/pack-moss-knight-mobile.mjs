// Build from the original split glTF without moving vertices or changing any section names.
import {readFileSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer'
import assert from 'node:assert/strict'
const dir='public/models/hunter'
const input=process.argv[2]??join(dir,'moss_knight_greatsword.glb')
const output=process.argv[3]??join(dir,'moss_knight_mobile.glb')
const file=readFileSync(input),jsonLength=file.readUInt32LE(12)
const source=JSON.parse(file.toString('utf8',20,20+jsonLength))
const blocks=[file.subarray(28+jsonLength),...source.buffers.slice(1).map(b=>readFileSync(join(dirname(input),b.uri)))]
const bytes=v=>blocks[v.buffer].subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength)
const access=i=>{
  const a=source.accessors[i],v=source.bufferViews[a.bufferView]
  assert.ok(!v.byteStride&&!a.sparse)
  return {a,bytes:bytes(v).subarray(a.byteOffset??0)}
}
const result={...source,bufferViews:[],accessors:[],buffers:[{byteLength:0},{byteLength:0,extensions:{EXT_meshopt_compression:{fallback:true}}}],extensionsUsed:['EXT_meshopt_compression'],extensionsRequired:['EXT_meshopt_compression']}
const data=[]
let total=0,fallback=0
const pad=(n,byte=0)=>Buffer.alloc((4-n%4)%4,byte)
function view(b,target){
  const id=result.bufferViews.length
  result.bufferViews.push({buffer:0,byteOffset:total,byteLength:b.byteLength,...(target?{target}:{})})
  const end=pad(b.byteLength)
  data.push(b,end);total+=b.byteLength+end.length
  return id
}
function accessor(a,b,target,count,extra={}){
  const id=result.accessors.length
  const {bufferView,byteOffset:originalOffset,...rest}=a
  const mode=target===34963?'TRIANGLES':'ATTRIBUTES'
  const stride=b.byteLength/count
  const encoded=MeshoptEncoder.encodeGltfBuffer(b,count,stride,mode)
  const storage=view(Buffer.from(encoded))
  const {byteOffset,byteLength}=result.bufferViews.pop()
  result.bufferViews.push({buffer:1,byteOffset:fallback,byteLength:b.length,target,
    extensions:{EXT_meshopt_compression:{buffer:0,byteOffset,byteLength,byteStride:stride,count,mode}}})
  fallback+=b.length+pad(b.length).length
  result.accessors.push({...rest,...extra,count,bufferView:storage})
  return id
}
await Promise.all([MeshoptSimplifier.ready,MeshoptEncoder.ready])
MeshoptSimplifier.useExperimentalFeatures=true
let trisBefore=0,trisAfter=0,verts=0
result.meshes=source.meshes.map((mesh,part)=>({...mesh,primitives:mesh.primitives.map(p=>{
  const old=access(p.indices)
  const indices=Uint32Array.from({length:old.a.count},(_,i)=>old.a.componentType===5123?old.bytes.readUInt16LE(i*2):old.bytes.readUInt32LE(i*4))
  const pos=access(p.attributes.POSITION),vertexCount=pos.a.count
  const positions=new Float32Array(vertexCount*3)
  for(let i=0;i<positions.length;i++)positions[i]=pos.bytes.readFloatLE(i*4)
  const normals=access(p.attributes.NORMAL),tex=access(p.attributes.TEXCOORD_0)
  const attr=new Float32Array(vertexCount*5)
  for(let i=0;i<vertexCount;i++){
    for(let j=0;j<3;j++)attr[i*5+j]=normals.bytes.readFloatLE((i*3+j)*4)
    for(let j=0;j<2;j++)attr[i*5+3+j]=tex.bytes.readFloatLE((i*2+j)*4)
  }
  const ratio=part===1?.22:part===3||part===5?.40:.36
  const target=Math.max(24,Math.round(indices.length*ratio/3)*3)
  const [reduced]=indices.length<600?[indices]:MeshoptSimplifier.simplifyWithAttributes(indices,positions,3,attr,5,[.18,.18,.18,.055,.055],null,target,.009,[])
  const [mapping,count]=MeshoptEncoder.reorderMesh(reduced,true,true)
  trisBefore+=indices.length/3;trisAfter+=reduced.length/3;verts+=count
  assert.ok(count<=65535)
  const packed=Buffer.alloc(reduced.length*2)
  for(let i=0;i<reduced.length;i++)packed.writeUInt16LE(reduced[i],i*2)
  const attributes={}
  for(const [name,id] of Object.entries(p.attributes)){
    const {a,bytes}=access(id)
    assert.equal(a.componentType,5126)
    const stride=4*Number(a.type.at(-1))
    const b=Buffer.alloc(count*stride)
    for(let i=0;i<vertexCount;i++)if(mapping[i]<count)
      bytes.copy(b,mapping[i]*stride,i*stride,(i+1)*stride)
    attributes[name]=accessor(a,b,34962,count)
  }
  const index=accessor(old.a,packed,34963,reduced.length,{componentType:5123,min:[0],max:[count-1]})
  return {...p,indices:index,attributes}
})}))
const convert=`
from PIL import Image
from io import BytesIO
import sys
im=Image.open(BytesIO(sys.stdin.buffer.read())).convert('RGB')
normal=sys.argv[1]=='normal'
im.thumbnail((384,384) if normal else (768,768),Image.Resampling.LANCZOS)
im.save(sys.stdout.buffer,format='PNG' if normal else 'JPEG',optimize=True,quality=88,subsampling=0)
`
result.images=source.images.map(image=>{
  const normal=image.name.endsWith('tangent detail')
  const converted=spawnSync('python3',['-c',convert,normal?'normal':'color'],{input:bytes(source.bufferViews[image.bufferView]),maxBuffer:4_000_000})
  assert.equal(converted.status,0,converted.stderr.toString())
  return {...image,mimeType:normal?'image/png':'image/jpeg',bufferView:view(converted.stdout)}
})
result.buffers[0].byteLength=total
result.buffers[1].byteLength=fallback
const contents=Buffer.from(JSON.stringify(result))
const text=Buffer.concat([contents,pad(contents.length,32)])
const header=Buffer.alloc(20),bin=Buffer.alloc(8)
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+text.length+total,8);header.writeUInt32LE(text.length,12);header.write('JSON',16)
bin.writeUInt32LE(total);bin.write('BIN\0',4)
writeFileSync(output,Buffer.concat([header,text,bin,...data]))
console.log(JSON.stringify({sourceBytes:blocks.reduce((n,b)=>n+b.length,20+jsonLength+8),bytes:28+text.length+total,trisBefore,trisAfter,verts}))
