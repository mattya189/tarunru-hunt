import {createHash} from 'node:crypto'
import {existsSync,readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'

const idPattern=/^[A-Za-z0-9_-]+$/
const slots=['outfit','model','weapon','material','texture','effect','motion','voice','sound','intro','victory','palette']
export function compileSkins(records,hasAsset=()=>true){
  const owners=new Map(),seen=new Set(),files=new Map()
  for(const record of records){
    const keys=['id','owner','name','description','rarity','category','thumbnail','unlock','releaseDate','order','limited','appearance']
    if(Object.keys(record).some(key=>!keys.includes(key)))throw Error('Unexpected skin property '+record.id)
    const {id,owner,name,description='',rarity='standard',category='outfit',thumbnail,unlock,releaseDate,order=0,limited=false,appearance}=record
    if(typeof id!=='string'||!idPattern.test(id)||id==='default'||seen.has(id)||!/^((hunter|monster)\/[A-Za-z0-9_-]+)$/.test(owner)||!name||!appearance)throw Error('Invalid skin '+id)
    seen.add(id)
    if(!Number.isFinite(order)||!Array.isArray(appearance.layers)||!unlock?.type)throw Error('Incomplete skin '+id)
    if(releaseDate && !Number.isFinite(Date.parse(releaseDate)))throw Error('Invalid releaseDate '+id)
    const asset=path=>{if(typeof path!=='string'||!path||path.includes('..')||!hasAsset(path))throw Error('Missing asset '+id+' '+path)}
    if(thumbnail)asset(thumbnail)
    if(Object.keys(appearance).some(key=>!['layers','legacy'].includes(key)))throw Error('Invalid appearance '+id)
    if(appearance.legacy && !['moss_knight','dark-flare'].includes(id))throw Error('Unknown legacy renderer '+id)
    for(const layer of appearance.layers){
      if(!slots.includes(layer.slot)||Object.keys(layer).some(k=>!['slot','path','target','color','clip','event'].includes(k)))throw Error('Invalid visual layer '+id)
      if(layer.slot==='palette' || layer.slot==='material'){
        if(!/^#[0-9a-f]{6}$/i.test(layer.color))throw Error('Invalid colour '+id)
      }else asset(layer.path)
      if(layer.slot==='motion' && (!layer.clip||!layer.event))throw Error('Motion requires clip and event '+id)
    }
    const list=owners.get(owner)??[]
    list.push({id,owner,name,description,rarity,category,thumbnail,unlock,releaseDate,order,limited})
    owners.set(owner,list)
    files.set(owner+'/detail/'+id+'.json',JSON.stringify(appearance))
  }
  for(const [owner,list] of owners){
    list.sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id,'en'))
    const pages=[]
    for(let i=0;i<list.length;i+=128){
      const path=owner+'/list/'+pages.length+'.json'
      files.set(path,JSON.stringify(list.slice(i,i+128)));pages.push(path)
    }
    const search=[]
    if(list.length>128)for(let i=0;i<list.length;i+=4096){
      const path=owner+'/search/'+search.length+'.json'
      files.set(path,JSON.stringify(list.slice(i,i+4096)));search.push(path)
    }
    files.set(owner+'/index.json',JSON.stringify({count:list.length,pages,search}))
  }
  const hash=createHash('sha256')
  for(const [path,body] of files)hash.update(path).update('\0').update(body).update('\0')
  return {files,version:hash.digest('hex').slice(0,16),owners:[...owners.keys()]}
}

export function skinCatalog(testRecords){
  let compiled,root
  function compile(){
    const legacy=JSON.parse(readFileSync(join(root,'src/hunter-skins.json'),'utf8')).map(s=>({
      id:s.id,name:s.name,unlock:s.unlock,owner:'hunter/'+s.hunterId,thumbnail:'hunters/'+s.id+'.webp',category:s.model.startsWith('palette:')?'palette':'outfit',
      appearance:{legacy:s.id,layers:[]},
    }))
    const dir=join(root,'content/skins')
    const extra=existsSync(dir)?readdirSync(dir,{recursive:true,encoding:'utf8'}).filter(p=>p.endsWith('.json')).sort().map(p=>JSON.parse(readFileSync(join(dir,p),'utf8'))):[]
    return compileSkins([...legacy,...extra,...(testRecords?.()??[])],p=>existsSync(join(root,'public',p)))
  }
  return {
    name:'skin-catalog',
    configResolved(config){root=config.root},
    buildStart(){compiled=compile()},
    resolveId(id){if(id==='virtual:skin-catalog')return '\0'+id},
    load(id){
      if(id!=='\0virtual:skin-catalog')return
      return 'export const version='+JSON.stringify(compiled.version)+';export const owners='+JSON.stringify(compiled.owners)
    },
    configureServer(server){
      server.watcher.add(join(root,'content/skins'))
      server.watcher.on('all',(_,file)=>{
        if(file.includes('/content/skins/')||file.endsWith('/hunter-skins.json')){
          compiled=compile()
          const mod=server.moduleGraph.getModuleById('\0virtual:skin-catalog')
          if(mod)server.moduleGraph.invalidateModule(mod)
          server.ws.send({type:'full-reload'})
        }
      })
      server.middlewares.use((req,res,next)=>{
        const prefix='/skin-data/'+compiled.version+'/'
        const path=req.url?.split('?')[0]
        if(!path?.startsWith(prefix))return next()
        const body=compiled.files.get(path.slice(prefix.length))
        res.statusCode=body?200:404;res.setHeader('Content-Type','application/json');res.end(body)
      })
    },
    generateBundle(){for(const [path,source] of compiled.files)this.emitFile({type:'asset',fileName:'skin-data/'+compiled.version+'/'+path,source})},
  }
}
