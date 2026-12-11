import {createServer} from 'vite'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const server=await createServer({server:{middlewareMode:true},optimizeDeps:{noDiscovery:true}})
try{
 const load=p=>server.ssrLoadModule('/src/'+p+'.ts')
 const [invest,quests,guild,hunters,fields,sequence,movies]=await Promise.all(['investigation/quest-generation/catalog','quests','guild','hunters/registry','fields','sequential-hunts','movies/premiere'].map(load))
 const {investigationMonster,targets}=invest, links=new Map(), references=new Map()
 function add(hunt,id,route,story,name=hunt.name){
   assert(!links.has(id),'Duplicate quest '+id)
   links.set(id,{id,name,route,boss:hunt.monster.id,story})
   const members=sequence.sequentialMembers(hunt.monster)??[hunt.monster]
   for(const unit of members){
     const set=references.get(unit.id)??new Set();set.add(id);references.set(unit.id,set)
   }
 }
 for(const story of guild.guildStories)for(const q of story.quests)add(q.hunt,q.id,'guild',story.id,q.title)
 for(const q of quests.quests)if(q.event)add(q,q.monster.id,'event')
 for(const q of quests.onslaughtQuests)add(q,'onslaught/'+q.monster.id,'onslaught')
 add(quests.darkFlareExtraQuest,'extra/'+quests.darkFlareExtraQuest.monster.id,'extra')
 const families={
  'monster001':['monster001','tarunru-emperor','tarunru-variant'],
  'revotenshi':['revotenshi','revotenshi-variant','revotenshi-veteran'],
  'MON_001':['MON_001','MON_001_OVERGROWTH'],'kouencho':['kouencho','kouencho-enen'],
  'kogobon':['kogobon','kogobon-emperor'],'terracular-raven':['terracular-raven','terracular-raven-emperor'],
 }
 const alternate={ 'dos-pou':'earth-dos-pou',wraith:'earth-wraith',galdhand:'earth-galdhand',utsumania:'earth-utsumania','tarunru-variant':'earth-tarunru-variant'}
 const {anomalyDefinitions}=await load('investigation/extensions/registry')
 const {SPECIFIC_ANOMALIES}=await server.ssrLoadModule('/src/investigation/data/anomalies/monster-specific/index.ts')
 const cards=targets.map(t=>{
   const data=investigationMonster(t.id),args=[t.id,t.battleId,alternate[t.id]].filter(Boolean)
   const family=Object.entries(families).find(([,ids])=>ids.includes(t.id))?.[0]??t.id
   const variant=t.id===family?'通常':t.id.includes('variant')?'亜種':data.series==='veteran'?'歴戦':'強化'
   const icon=quests.monsterIcon(investigationMonster(t.battleId)).replace(/^.*?icons\//,'icons/')
   const assets=new Set([data.model].filter(Boolean))
   for(const id of args){
     const movie=movies.premiereForBoss(id)
     if(movie)assets.add('movies/premiere/'+movie.id+'.mp4')
   }
   return {id:t.id,kind:'monster',name:data.name,aliases:args.filter(id=>id!==t.id),family,variant,difficulty:String(t.stars),
    fields:invest.fields.filter(f=>invest.fits([t],f)).map(f=>f.id),quests:[...new Set(args.flatMap(id=>[...(references.get(id)??[])]))],
    anomalies:[...SPECIFIC_ANOMALIES,...anomalyDefinitions].filter(a=>a.kind==='monster'&&a.monsters?.includes(t.id)).map(a=>a.id),assets:[...assets],thumbnail:existsSync('public/'+icon)?icon:undefined}
 })
 for(const [id,p] of Object.entries(hunters.hunterProfiles)){
   const thumbnail=p.thumbnail??'hunters/'+id+({sniper:'.svg',naganotama:'.jpg'}[id]??'.webp')
   cards.push({id,kind:'hunter',name:p.name,aliases:p.aliases??[],family:p.family??id,variant:'通常',difficulty:p.difficulty,fields:[...fields.registeredFieldIds],quests:[...links.keys()],anomalies:[],assets:p.assets??[],thumbnail})
 }
 const target='src/content/base-catalog.json'
 const bytes=JSON.stringify({cards,quests:[...links.values()]},null,2)+'\n'
 if(process.argv.includes('--write'))writeFileSync(target,bytes)
 else assert.equal(readFileSync(target,'utf8'),bytes,'Run node tools/export-catalog.mjs --write')
 for(const card of cards)for(const asset of [...card.assets,card.thumbnail].filter(Boolean))assert.ok(existsSync('public/'+asset),card.id+' '+asset)
 console.log(JSON.stringify({hunters:hunters.hunterIds.length,canonicalMonsters:targets.length,fields:fields.registeredFieldIds.length,questLinks:links.size}))
}finally{await server.close()}
