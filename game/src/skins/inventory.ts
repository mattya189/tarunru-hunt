import type { SkinFlags } from './catalog'
type Entry=SkinFlags & {owner:string;id:string}
let database:Promise<IDBDatabase>|undefined
function open(){
  if(!database)database=new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('megane-hunt-skin-inventory',1)
    request.onupgradeneeded=()=>{
      const store=request.result.createObjectStore('items',{keyPath:['owner','id']})
      store.createIndex('owner','owner')
    }
    request.onsuccess=()=>{
      request.result.onversionchange=()=>{request.result.close();database=undefined}
      resolve(request.result)
    }
    request.onerror=()=>reject(request.error)
  }).catch(error=>{database=undefined;throw error})
  return database
}
export async function inventoryFor(owner:string){
  const db=await open()
  return new Promise<Map<string,Entry>>((resolve,reject)=>{
    const request=db.transaction('items').objectStore('items').index('owner').getAll(owner)
    request.onsuccess=()=>resolve(new Map(request.result.map((entry:Entry)=>[entry.id,entry])))
    request.onerror=()=>reject(request.error)
  })
}
async function edit(owner:string,id:string,update:(entry:Entry)=>void){
  const db=await open()
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('items','readwrite'),store=tx.objectStore('items')
    const request=store.get([owner,id])
    request.onsuccess=()=>{
      const entry:Entry=request.result??{owner,id}
      update(entry);store.put(entry)
    }
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??new Error('Skin save aborted'))
  })
}
export const grantSkin=(owner:string,id:string,at=Date.now())=>edit(owner,id,entry=>{
  if(!entry.owned){entry.owned=true;entry.acquired=at}
})
export const favoriteSkin=(owner:string,id:string,favorite:boolean)=>edit(owner,id,entry=>{entry.favorite=favorite})
