// Emit optional draw indices only. Source vertices, collision support and animation remain untouched.
import {readFileSync,writeFileSync} from 'node:fs'
import {MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer'
import assert from 'node:assert/strict'
await Promise.all([MeshoptDecoder.ready,MeshoptSimplifier.ready])
for(const path of process.argv.slice(2)){
  const file=readFileSync(path),length=file.readUInt32LE(12),base=file.subarray(28+length)
  const json=JSON.parse(file.toString('utf8',20,20+length))
  const decoded=new Map()
  function view(id){
    if(decoded.has(id))return decoded.get(id)
    const v=json.bufferViews[id],m=v.extensions?.EXT_meshopt_compression
    let b
    if(m){
      assert.equal(m.buffer,0)
      const data=new Uint8Array(m.count*m.byteStride)
      MeshoptDecoder.decodeGltfBuffer(data,m.count,m.byteStride,base.subarray(m.byteOffset??0,(m.byteOffset??0)+m.byteLength),m.mode,m.filter)
      b=Buffer.from(data.buffer)
    }else{
      assert.equal(v.buffer,0)
      b=base.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength)
    }
    decoded.set(id,b);return b
  }
  const getter=(id,size)=>{
    const a=json.accessors[id],v=json.bufferViews[a.bufferView],data=view(a.bufferView)
    assert.ok(!a.sparse)
    const read={5120:'readInt8',5121:'readUInt8',5122:'readInt16LE',5123:'readUInt16LE',5125:'readUInt32LE',5126:'readFloatLE'}[a.componentType]
    const width={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[a.componentType],stride=v.byteStride??width*size
    return {a,get:(i,j=0)=>data[read]((a.byteOffset??0)+i*stride+j*width)}
  }
  let before=0,after=0
  const sections=[]
  for(const [mesh,m] of json.meshes.entries())for(const [primitive,p] of m.primitives.entries()){
    if(p.indices===undefined||(p.mode??4)!==4)continue
    const source=getter(p.indices,1),n=source.a.count
    if(n<3600)continue
    const pos=getter(p.attributes.POSITION,3)
    const points=new Float32Array(pos.a.count*3)
    for(let i=0;i<pos.a.count;i++)for(let j=0;j<3;j++)points[i*3+j]=pos.get(i,j)
    const inds=Uint32Array.from({length:n},(_,i)=>source.get(i))
    const [lod]=MeshoptSimplifier.simplify(inds,points,3,Math.floor(n*.30/3)*3,.009,[])
    if(lod.length>n*.82)continue
    const width=pos.a.count>65535?4:2,header=Buffer.alloc(8)
    header.writeUInt16LE(mesh);header.writeUInt8(primitive,2);header.writeUInt8(width,3);header.writeUInt32LE(lod.length,4)
    const data=Buffer.alloc(lod.length*width)
    for(let i=0;i<lod.length;i++)data[width===2?'writeUInt16LE':'writeUInt32LE'](lod[i],i*width)
    sections.push(header,data);before+=n;after+=lod.length
  }
  const head=Buffer.alloc(8);head.write('LIDX');head.writeUInt32LE(sections.length/2,4)
  const packed=Buffer.concat([head,...sections])
  writeFileSync(path.replace(/\.glb$/,'.minimum.bin'),packed)
  console.log(path, before/3,'→',after/3,'triangles in affected parts;',packed.length,'bytes')
}
