import type { SkinCard } from './catalog'
import { filterSkins,type SkinFlags,type SkinFilter } from './filter'

let urls:string[]=[], catalogue:Promise<SkinCard[]>|undefined,latest=0
async function readAll(){
  const rows:SkinCard[]=[]
  for(const path of urls){
    const response=await fetch(path)
    if(!response.ok)throw Error('Skin search HTTP '+response.status)
    rows.push(...await response.json() as SkinCard[])
  }
  return rows
}
type Query={id:number;filter:SkinFilter;page:number;size:number;records:Map<string,SkinFlags>;clears:string[]}
self.onmessage=async({data}:MessageEvent<{urls:string[]}|Query>)=>{
  if('urls' in data){urls=data.urls;catalogue=undefined;return}
  latest=data.id
  try{
    const rows=await (catalogue??=readAll().catch(error=>{catalogue=undefined;throw error}))
    if(latest!==data.id)return
    const clears=new Set(data.clears)
    const hits=filterSkins(rows,data.filter,card=>{
      const entry=data.records.get(card.id)
      return {...entry,owned:!!entry?.owned||card.unlock.type==='default'||!!card.unlock.questId&&clears.has(card.unlock.questId)}
    })
    const page=Math.min(data.page,Math.max(0,Math.ceil(hits.length/data.size)-1))
    self.postMessage({id:data.id,total:hits.length,page,rows:hits.slice(page*data.size,(page+1)*data.size)})
  }catch(error){self.postMessage({id:data.id,error:String(error)})}
}
