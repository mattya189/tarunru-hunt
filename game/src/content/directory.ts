import base from './base-catalog.json'
import { CharacterRegistry,type Card,type QuestLink,type Kind } from './registry'
import { assetUrl } from './asset-url'
import '../skins/browser.css'

const extraCards=import.meta.glob<Card>('../encounters/*/card.json',{eager:true,import:'default'})
const extraQuests=import.meta.glob<QuestLink>('./quests/*/card.json',{eager:true,import:'default'})
export const directory=new CharacterRegistry([...base.cards as Card[],...Object.values(extraCards)],[...base.quests,...Object.values(extraQuests)])
const loaders=import.meta.glob<{default:(typeof import('../quests').quests)[number]}>('./quests/*/quest.ts')
export async function extensionQuest(id:string){
  const load=loaders['./quests/'+id+'/quest.ts']
  if(!load)throw Error('Missing quest module '+id)
  return (await load()).default
}

export function showDirectory(kind:Kind,unlocked:(card:Card)=>boolean,select:(card:Card,link?:QuestLink)=>void){
  const dialog=document.createElement('dialog');dialog.className='skin-library';dialog.setAttribute('aria-label','キャラクター検索')
  dialog.innerHTML=`<header><strong>キャラクター検索</strong><button data-close>閉じる</button></header>
    <form><input name="name" type="search" placeholder="名前・別名" aria-label="名前・別名">
    <select name="family" aria-label="系統"></select><select name="difficulty" aria-label="難易度"></select><select name="variant" aria-label="個体分類"></select>
    <select name="unlock" aria-label="解放状況"><option value="">全て</option><option value="yes">解放済み</option><option value="no">未解放</option></select></form>
    <div class="skin-body"><section data-cards></section><section data-detail></section></div>
    <footer><button data-prev>‹</button><span data-page></span><button data-next>›</button></footer>`
  document.querySelector('#game')!.append(dialog);dialog.showModal()
  const el=<T extends HTMLElement=HTMLElement>(key:string)=>dialog.querySelector<T>(key)!
  const form=el<HTMLFormElement>('form')
  const all=directory.search(kind,{})
  for(const [field,label] of [['family','系統'],['difficulty','難易度'],['variant','個体分類']] as const){
    const options=el<HTMLSelectElement>('[name='+field+']')
    options.add(new Option(label,''))
    for(const value of new Set(all.map(card=>card[field])))options.add(new Option(field==='family'?(directory.get(value)?.name??value):value,value))
  }
  let page=0
  function detail(card:Card){
    const panel=el('[data-detail]');panel.replaceChildren()
    const name=document.createElement('strong');name.textContent=card.name;panel.append(name)
    if(kind==='hunter'){
      const button=document.createElement('button');button.textContent='キャラクター詳細';button.onclick=()=>{dialog.close();select(card)};panel.append(button)
    }else{
      const links=directory.forQuest(card).filter(q=>q.route!=='extra')
      const menu=document.createElement('select');menu.setAttribute('aria-label','対応クエスト')
      for(const link of links)menu.add(new Option(link.name,link.id))
      const button=document.createElement('button');button.textContent='クエスト詳細';button.disabled=!links.length
      button.onclick=()=>{dialog.close();select(card,directory.quest(menu.value))}
      panel.append(menu,button)
    }
  }
  function render(){
    const data=new FormData(form),val=(key:string)=>String(data.get(key)??'')
    const hits=directory.search(kind,{name:val('name'),difficulty:val('difficulty'),family:val('family'),variant:val('variant'),unlocked:val('unlock')?val('unlock')==='yes':undefined},unlocked)
    const box=el('[data-cards]');box.replaceChildren();el('[data-detail]').replaceChildren()
    for(const card of hits.slice(page*4,page*4+4)){
      const button=document.createElement('button');button.onclick=()=>detail(card)
      if(card.thumbnail){const icon=new Image();icon.alt='';icon.src=assetUrl(card.thumbnail);button.append(icon)}
      const label=document.createElement('span');label.textContent=card.name;button.append(label);box.append(button)
    }
    el('[data-page]').textContent=hits.length?(page+1)+' / '+Math.ceil(hits.length/4):'0 件'
    el<HTMLButtonElement>('[data-prev]').disabled=page===0
    el<HTMLButtonElement>('[data-next]').disabled=(page+1)*4>=hits.length
  }
  el('[data-prev]').onclick=()=>{page--;render()};el('[data-next]').onclick=()=>{page++;render()}
  el('[data-close]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove()
  form.onsubmit=e=>e.preventDefault();form.oninput=()=>{page=0;render()};render()
}
