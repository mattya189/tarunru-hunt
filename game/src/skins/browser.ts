import { assetUrl } from '../content/asset-url'
import { equippedId,eventCleared,clearedEvents } from '../hunter-skins'
import { inventoryPage,favoriteSkin } from './inventory'
import { prefix,filterSkins,listSkinPages,readAppearance,readSkinPage,type SkinCard,type SkinFlags } from './catalog'
import './browser.css'

const PAGE=4
export async function showSkinBrowser(hunter:string,equip:(card?:SkinCard)=>Promise<void>){
  const dialog=document.createElement('dialog'),owner='hunter/'+hunter
  dialog.className='skin-library';dialog.setAttribute('aria-label','スキン一覧')
  dialog.innerHTML=`<header><strong>スキン一覧</strong><button data-close>閉じる</button></header>
    <form><input name="search" type="search" aria-label="名前検索" placeholder="名前検索">
    <input name="rarity" aria-label="レアリティ" placeholder="レアリティ">
    <select name="ownership" aria-label="入手状況"><option value="">全て</option><option value="owned">入手済み</option><option value="locked">未入手</option></select>
    <select name="sort" aria-label="並び順"><option value="">表示順</option><option value="acquired">新規入手順</option><option value="release">実装順</option></select>
    <label><input type="checkbox" name="limited">限定</label><label><input type="checkbox" name="favorite">お気に入り</label></form>
    <div class="skin-body"><section data-cards aria-label="スキン"></section><section data-preview aria-label="選択中のプレビュー"></section></div>
    <footer><button data-prev aria-label="前のページ">‹</button><span data-page></span><button data-next aria-label="次のページ">›</button>
    <button data-default>標準を装備</button><span role="status"></span></footer>`
  document.querySelector('#game')!.append(dialog);dialog.showModal()
  const el=<T extends HTMLElement=HTMLElement>(selector:string)=>dialog.querySelector<T>(selector)!
  const ownerLife=new AbortController()
  let query:AbortController|undefined,preview:AbortController|undefined,page=0
  const status=el('[role=status]'),form=el<HTMLFormElement>('form')
  let worker:Worker|undefined,serial=0
  const close=()=>dialog.close()
  dialog.addEventListener('close',()=>{ownerLife.abort();worker?.terminate();query?.abort();preview?.abort();dialog.remove()},{once:true})
  el('[data-close]').onclick=close
  function report(error:unknown){if(dialog.open)status.textContent=error instanceof Error?error.message:String(error)}
  const save=async(card?:SkinCard)=>{try{await equip(card);close()}catch(error){report(error)}}
  el('[data-default]').onclick=()=>void save()
  try{
    const index=await listSkinPages(owner,ownerLife.signal)
    let records=new Map<string,SkinFlags>()
    const pageFlags=(rows:SkinCard[])=>inventoryPage(owner,rows.map(c=>c.id)).catch(()=>new Map<string,SkinFlags>())
    const flags=(card:SkinCard):SkinFlags=>{
      const record=records.get(card.id)
      return {...record,owned:!!record?.owned||card.unlock.type==='default'||!!card.unlock.questId&&eventCleared(card.unlock.questId)}
    }
    async function pick(card:SkinCard){
      preview?.abort()
      const control=preview=new AbortController(),slot=el('[data-preview]')
      slot.replaceChildren()
      const title=document.createElement('strong'),info=document.createElement('span'),favorite=document.createElement('button'),apply=document.createElement('button'),canvas=document.createElement('canvas')
      title.textContent=card.name;info.textContent=card.description;favorite.textContent=flags(card).favorite?'★ お気に入り':'☆ お気に入り'
      apply.textContent=equippedId(hunter)===card.id?'装備中':flags(card).owned?'装備する':'未入手'
      apply.disabled=true
      slot.append(title,info,canvas,favorite,apply)
      favorite.onclick=async()=>{
        favorite.disabled=true
        try{
          const value=!flags(card).favorite
          await favoriteSkin(owner,card.id,value)
          records.set(card.id,{...records.get(card.id),favorite:value})
          worker?.postMessage({changed:true})
          favorite.textContent=value?'★ お気に入り':'☆ お気に入り'
          if(new FormData(form).get('favorite'))await render()
        }catch(error){report(error)}finally{favorite.disabled=false}
      }
      apply.onclick=()=>void save(card)
      try{
        const [spec,{previewSkin}]=await Promise.all([readAppearance(owner,card.id,control.signal),import('./preview')])
        control.signal.throwIfAborted()
        await previewSkin(canvas,hunter,spec,control.signal)
        apply.disabled=!flags(card).owned
      }catch(error){if(!control.signal.aborted)report(error)}
    }
    async function render(){
      query?.abort()
      const control=query=new AbortController()
      const data=new FormData(form)
      const filter={name:String(data.get('search')??''),rarity:String(data.get('rarity')??''),ownership:String(data.get('ownership')??''),sort:String(data.get('sort')??''),limited:data.has('limited'),favorite:data.has('favorite')}
      const filtered=Object.values(filter).some(Boolean)
      try{
        let rows:SkinCard[]=[],total=index.count
        if(filtered && index.search?.length){
          if(!worker){
            worker=new Worker(new URL('./search-worker.ts',import.meta.url),{type:'module'})
            worker.postMessage({urls:index.search.map(path=>new URL(assetUrl(prefix+path),document.baseURI).href)})
          }
          const result=await new Promise<{total:number;rows:SkinCard[];page:number}>((resolve,reject)=>{
            const id=++serial
            const finish=()=>{worker?.removeEventListener('message',message);worker?.removeEventListener('error',failed);control.signal.removeEventListener('abort',cancel)}
            const message=(e:MessageEvent)=>{if(e.data.id!==id)return;finish();if(e.data.error)reject(Error(e.data.error));else resolve(e.data)}
            const cancel=()=>{finish();reject(control.signal.reason)}
            const failed=(event:ErrorEvent)=>{finish();reject(Error(event.message));worker?.terminate();worker=undefined}
            control.signal.addEventListener('abort',cancel,{once:true})
            worker!.addEventListener('message',message);worker!.addEventListener('error',failed)
            worker!.postMessage({id,filter,page,size:PAGE,owner,clears:clearedEvents()})
          })
          rows=result.rows;total=result.total;page=result.page
        }else if(filtered){
          for(const path of index.pages)rows.push(...await readSkinPage(path,control.signal))
          const values=await pageFlags(rows);control.signal.throwIfAborted();records=values
          rows=filterSkins(rows,filter,flags);total=rows.length
          page=Math.min(page,Math.max(0,Math.ceil(total/PAGE)-1))
          rows=rows.slice(page*PAGE,(page+1)*PAGE)
        }else if(total){
          const first=page*PAGE
          rows=(await readSkinPage(index.pages[Math.floor(first/128)],control.signal)).slice(first%128,first%128+PAGE)
        }
        const visible=await pageFlags(rows)
        control.signal.throwIfAborted();records=visible
        preview?.abort();el('[data-preview]').replaceChildren()
        const cards=el('[data-cards]');cards.replaceChildren()
        for(const card of rows){
          const button=document.createElement('button')
          if(card.thumbnail){const image=new Image();image.loading='lazy';image.alt='';image.src=assetUrl(card.thumbnail);button.append(image)}
          const label=document.createElement('span')
          label.textContent=card.name+(equippedId(hunter)===card.id?' · 装備中':'')
          button.append(label);button.onclick=()=>void pick(card);cards.append(button)
        }
        el('[data-page]').textContent=total?(page+1)+' / '+Math.ceil(total/PAGE):'0 件'
        el<HTMLButtonElement>('[data-prev]').disabled=page===0
        el<HTMLButtonElement>('[data-next]').disabled=(page+1)*PAGE>=total
        status.textContent=rows.length?'':'該当するスキンなし'
      }catch(error){if(!control.signal.aborted)report(error)}
    }
    form.onsubmit=e=>e.preventDefault()
    form.oninput=()=>{page=0;void render()}
    el('[data-prev]').onclick=()=>{if(page>0){page--;void render()}}
    el('[data-next]').onclick=()=>{page++;void render()}
    await render()
  }catch(error){if(!ownerLife.signal.aborted)report(error)}
}
