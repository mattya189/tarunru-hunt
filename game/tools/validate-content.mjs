import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createServer} from 'vite'
import {compileSkins} from '../build/skins.mjs'
const server=await createServer({server:{middlewareMode:true},optimizeDeps:{noDiscovery:true}})
const base=JSON.parse(fs.readFileSync('src/content/base-catalog.json'))
function available(asset){return fs.existsSync(path.join('public',asset))}
const errors=[]
try{
  const load=path=>server.ssrLoadModule('/src/'+path+'.ts')
  const [reg,registry,hunt,audio,movies,config,quest,guild,fields]=await Promise.all(['content/registry','encounters/registry','hunters/registry','battle-audio','movies/premiere','config','quests','guild','fields'].map(load))
  new reg.CharacterRegistry(base.cards,base.quests)
  await (await load('content/abilities')).validateAbilityPacks()
  const sounds=audio.soundAssetList(),soundIds=new Set(sounds.map(s=>s.id))
  const {SPECIFIC_ANOMALIES}=await load('investigation/data/anomalies/monster-specific/index')
  const {anomalyDefinitions}=await load('investigation/extensions/registry')
  const anomalies=new Set([...SPECIFIC_ANOMALIES,...anomalyDefinitions].map(a=>a.id))
  for(const {path,id} of sounds)if(!available(path))errors.push('Sound '+id+' '+path)
  for(const movie of movies.premieres)if(!available('movies/premiere/'+movie.id+'.mp4'))errors.push('Movie '+movie.id)
  for(const fieldId of fields.registeredFieldIds){
    const field=fields.fieldFor(fieldId)
    if(typeof field.landscape==='object'&&!available(field.landscape.path))errors.push('Field '+fieldId)
  }
  const views=[...quest.quests,...quest.onslaughtQuests,...guild.guildStories.flatMap(s=>s.quests.map(q=>q.hunt))]
  const folder='src/content/quests'
  if(fs.existsSync(folder))for(const id of fs.readdirSync(folder)){
    const data=await load('content/quests/'+id+'/quest')
    const card=JSON.parse(fs.readFileSync(folder+'/'+id+'/card.json'))
    if(card.id!==id||card.boss!==data.default.monster.id)errors.push('Quest link '+id)
    views.push(data.default)
  }
  const actorIds=new Set(),byId=new Map()
  for(const dir of fs.readdirSync('src/encounters',{withFileTypes:true}).filter(d=>d.isDirectory())){
    const p='src/encounters/'+dir.name+'/'
    for(const id of JSON.parse(fs.readFileSync(p+'ids.json'))){
      if(actorIds.has(id))errors.push('Duplicate '+id)
      actorIds.add(id)
      if(!(await registry.encounterFactory({id}))?.create)errors.push('No factory '+id)
    }
    if(fs.existsSync(p+'card.json')){
      const card=JSON.parse(fs.readFileSync(p+'card.json'))
      for(const asset of [...card.assets,card.thumbnail].filter(Boolean))if(!available(asset))errors.push('Asset '+asset)
      byId.set(card.id,card)
    }
  }
  new reg.CharacterRegistry([...base.cards,...byId.values()],[...base.quests,...(fs.existsSync(folder)?fs.readdirSync(folder).map(id=>JSON.parse(fs.readFileSync(folder+'/'+id+'/card.json'))):[])])
  for(const card of [...base.cards,...byId.values()]){
    if(card.fields.some(id=>!fields.registeredFieldIds.includes(id)))errors.push('Unknown field on '+card.id)
    if(card.anomalies.some(id=>!anomalies.has(id)))errors.push('Unknown anomaly on '+card.id)
  }
  for(const {monster:m} of views){
    if(!m.id||!m.name||!Number.isFinite(m.hp)||m.hp<=0||m.model&&!available(m.model))errors.push('Monster '+m.id)
    if(m.fieldId&&!fields.registeredFieldIds.includes(m.fieldId))errors.push('Field on '+m.id)
    if(m.attacks)for(const a of Object.values(m.attacks)){
      if(a.voice&&!soundIds.has(a.voice))errors.push('Unknown attack voice '+m.id+' '+a.voice)
      for(const key of ['damage','cooldown','windup','active','recovery'])if(!Number.isFinite(a[key])||a[key]<0)errors.push(m.id+' '+a.id+' '+key)
    }
    for(const id of m.ai.enabledAttacks)if(!m.attacks?.[id])errors.push(m.id+' unknown attack '+id)
  }
  for(const skin of JSON.parse(fs.readFileSync('src/hunter-skins.json'))){
    if(!hunt.hunterIds.includes(skin.hunterId))errors.push('Skin owner '+skin.id)
    for(const asset of [skin.model,skin.compactModel].filter(a=>a&&!a.startsWith('palette:')))if(!available(asset))errors.push('Skin asset '+asset)
  }
  const allSkins=fs.existsSync('content/skins')?fs.readdirSync('content/skins',{recursive:true}).filter(f=>f.endsWith('.json')).map(f=>JSON.parse(fs.readFileSync('content/skins/'+f))):[]
  for(const skin of allSkins){
    const [kind,id]=skin.owner.split('/')
    if(kind==='hunter'?!hunt.hunterIds.includes(id):!base.cards.some(c=>c.id===id)&&!byId.has(id))errors.push('Invalid skin owner '+skin.owner)
  }
  compileSkins(allSkins,available)
  assert.equal(errors.length,0,errors.join('\n'))
  console.log(JSON.stringify({encounterIds:actorIds.size,hunters:hunt.hunterIds.length,questDefinitions:views.length,soundReferences:sounds.length,movies:movies.premieres.length}))
}finally{await server.close()}
