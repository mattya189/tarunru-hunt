// Generate real Vite field modules and per-actor move declarations outside the shipped catalogue.
import assert from 'node:assert/strict'
import {cpSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {createServer} from 'vite'
const root=mkdtempSync(join(tmpdir(),'megane-field-ability-'))
const write=(path,source)=>{
  const dest=join(root,path)
  mkdirSync(dirname(dest),{recursive:true})
  writeFileSync(dest,source)
}
let server
try{
  for(const path of ['src/fields.ts','src/content/abilities.ts']){
    mkdirSync(dirname(join(root,path)),{recursive:true})
    cpSync(path,join(root,path))
  }
  for(let i=0;i<128;i++)write('src/content/fields/FIELD_'+(2000+i)+'/field.ts',
    'export default {name:"試験地形'+i+'",radius:60,heightAt:()=>0}')
  const ids=[]
  for(let pack=0;pack<100;pack++){
    const namespace='pack-'+pack
    write('src/content/abilities/'+namespace+'/moves.ts',
      'export default Array.from({length:100},(_,i)=>({id:"move-"+i,name:"試験技"+i,damage:i,cooldown:1,windup:0,active:0,recovery:0,hit(){}}))')
    for(let i=0;i<100;i++)ids.push(namespace+'/move-'+i)
  }
  write('src/hunters/fixture/moves.json',JSON.stringify(ids))
  server=await createServer({root,configFile:false,cacheDir:join(root,'cache'),server:{middlewareMode:true,watch:null},logLevel:'error'})
  const fields=await server.ssrLoadModule('/src/fields.ts')
  for(let i=0;i<128;i++)assert.equal(fields.fieldFor('FIELD_'+(2000+i)).name,'試験地形'+i)
  const abilities=await server.ssrLoadModule('/src/content/abilities.ts')
  const moves=await abilities.actorAbilities('hunters','fixture')
  assert.equal(moves.size,10000)
  assert.equal(moves.get('pack-99/move-99').damage,99)
  assert.equal((await abilities.actorAbilities('hunters','empty')).size,0)
  console.log(JSON.stringify({fields:fields.registeredFieldIds.length,syntheticFields:128,abilityPacks:100,registeredAbilities:moves.size}))
}finally{await server?.close();rmSync(root,{recursive:true,force:true})}
