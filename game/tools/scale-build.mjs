// Run from game/. All synthetic IDs live in the caller's isolated output directory.
import {build,loadConfigFromFile} from 'vite'
import {readFileSync,realpathSync,statSync,readdirSync} from 'node:fs'
import {resolve,join,relative} from 'node:path'
import {performance} from 'node:perf_hooks'
import {skinCatalog} from '../build/skins.mjs'
const [out,ns='0',nm='0',nh='0']=process.argv.slice(2)
if(!out||!resolve(out).startsWith(realpathSync(process.env.TMPDIR||'/tmp')+'/megane-scale-'))throw Error('Use a temporary megane-scale- directory')
const target={skins:+ns,monsters:+nm,hunters:+nh}
const base=JSON.parse(readFileSync('src/content/base-catalog.json'))
const data=structuredClone(base)
const profiles={},actorPaths={},encounterIds=[]
for(const [kind,count] of [['monster',target.monsters],['hunter',target.hunters]]){
  const existing=base.cards.filter(c=>c.kind===kind).length
  for(let i=existing;i<count;i++){
    const id='fixture-'+kind+'-'+i,name='検証用'+kind+i
    data.cards.push({id,kind,name,family:kind+'-'+i%10,variant:'通常',difficulty:String(i%4+1),aliases:[],anomalies:[],assets:[],fields:['FIELD_001'],quests:[]})
    if(kind==='hunter'){
      profiles['./'+id+'/profile.ts']={name,difficulty:'中級者向け',trait:'試験用',controls:'試験用'}
      actorPaths['./'+id+'/actor.ts']=true
    }else encounterIds.push(id)
  }
}
if(target.monsters)for(let i=data.quests.length;i<10000;i++){
  const card=data.cards[i%data.cards.length],id='fixture-quest-'+i
  data.quests.push({id,name:'検証用依頼'+i,route:'fixture',boss:card.id});card.quests.push(id)
}
const skins=Array.from({length:Math.max(0,target.skins-2)},(_,i)=>({
  id:'fixture-skin-'+i,owner:'hunter/greatsword',name:'検証衣装'+String(i).padStart(6,'0'),description:'配信試験用',rarity:i%5?'normal':'rare',category:'palette',limited:i%7===0,order:i+1,
  releaseDate:'2026-01-01',thumbnail:'hunters/greatsword.webp',unlock:{type:'default'},appearance:{layers:[{slot:'palette',color:'#'+(i%16777216).toString(16).padStart(6,'0')}]}
}))
const plugin={name:'virtual-scale-fixture',enforce:'pre',
 load(id){if(id.endsWith('/content/base-catalog.json'))return JSON.stringify(data)},
 transform(code,id){
   if(target.hunters&&id.endsWith('/hunters/registry.ts'))return code.replace('export const hunterProfiles=',`Object.assign(profiles,${JSON.stringify(profiles)});for(const p of Object.keys(${JSON.stringify(actorPaths)}))actors[p]=actors['./greatsword/actor.ts'];export const hunterProfiles=`)
   if(target.monsters&&id.endsWith('/encounters/registry.ts'))return code.replace('export function encounterFactory',`for(const id of ${JSON.stringify(encounterIds)})loaders.set(id,loaders.get('ganmel')!);export function encounterFactory`)
 }}
const config=(await loadConfigFromFile({command:'build',mode:'production'},resolve('vite.config.ts'))).config
const started=performance.now()
await build({...config,configFile:false,logLevel:'error',plugins:[plugin,...config.plugins.filter(p=>p.name!=='skin-catalog'),skinCatalog(()=>skins)],build:{...config.build,outDir:resolve(out),emptyOutDir:true,reportCompressedSize:false}})
const elapsed=performance.now()-started
function volume(dir){let sum=0;for(const entry of readdirSync(dir,{withFileTypes:true})){const path=join(dir,entry.name);sum+=entry.isDirectory()?volume(path):statSync(path).size}return sum}
console.log(JSON.stringify({...target,buildMs:elapsed,publishedBytes:volume(out),files:readdirSync(out,{recursive:true}).length}))
