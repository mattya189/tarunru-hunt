import {Vector3,type Camera,type Scene} from 'three'
import {hunters,hunterUnlockHint,isHunterId} from '../hunter-selection'
import {storyProgress} from '../guild'
import {savedSkin} from '../hunter-skins'
import {playableHunters} from '../rankings'
import {warmQuestModels} from '../battle-assets'
import type {Controls} from '../input'
import type {Battle} from '../battle'
import type {Effects} from '../effects'
import type {MonsterData} from '../config'
import {catalog,scaled,type Mode} from './catalog'
import {Hunt,type Result} from './hunt'
import {Network,type Join,type Member,type Packet} from './network'
import './online.css'

interface Bridge{
  scene:Scene;input:Controls;fx:Effects;camera:Camera
  unlock:()=>void
  prepare:(data:MonsterData,members:Member[])=>Promise<{boss:Battle,players:Battle[]}>
  begin:(seat:Battle,member:Member)=>void
  result:(win:boolean)=>void
  release:()=>void
  exit:()=>void
}
const esc=(s:unknown)=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const time=(s:number)=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')
const btn=(id:string,label:string,primary=false)=>'<button data-online="'+id+'" class="'+(primary?'go':'')+'">'+label+'</button>'
const historyKey='megane-online-history-v1'
const log=()=>{try{return JSON.parse(localStorage.getItem(historyKey)||'[]') as Result[]}catch{return []}}
const gradeName=(g:string)=>g==='all'?'全危険度':g==='emperor'?'エンペラー':'★'+g
export class Lobby{
  private el=document.createElement('section')
  private hud=document.createElement('div')
  private net?:Network
  private mode:Mode='random'
  private grade='all'
  private invite?:string
  private options?:Join
  private since=0
  private phase:'menu'|'lobby'|'loading'|'waiting'|'live'|'result'='menu'
  private loaded=new Set<string>()
  private acknowledged=new Set<string>()
  private final?:Result
  private retryEnd=0
  private starting=false
  private deadline=0
  private battling?:Hunt
  private timeout=0
  private pos=new Vector3()
  private roster:Member[]=[]
  private pending?:Promise<unknown>
  private cancelled=false
  private closed=false
  private lastHud=0
  get active(){return this.phase==='live'?this.battling:undefined}
  constructor(private bridge:Bridge){
    this.el.className='online-shell';this.hud.className='online-hud'
    document.getElementById('game')!.append(this.el,this.hud)
    const match=location.hash.match(/^#coop=(random|raid)\.(all|[1-4]|emperor)\.([a-f\d-]{36})$/)
    if(match){this.mode=match[1] as Mode;this.grade=match[2];this.invite=match[3]}
    this.el.onclick=e=>{
      const id=(e.target as Element).closest<HTMLElement>('[data-online]')?.dataset.online
      if(id)void this.click(id).catch(err=>this.error(err))
    }
    this.menu()
    window.addEventListener('pagehide',this.hide)
    window.addEventListener('online',this.resume)
    document.addEventListener('visibilitychange',this.resume)
  }
  private hide=(e:PageTransitionEvent)=>{if(!e.persisted)this.net?.close()}
  private resume=()=>{
    if(this.active){
      this.bridge.input.clear()
      if(this.net?.host)return
      this.net?.send({type:'neutral'})
      if(!document.hidden)this.net?.send({type:'resync'})
    }
  }
  private panel(title:string,content:string,actions:string){
    this.el.hidden=false
    this.el.innerHTML='<article><header><strong>'+title+'</strong><span>協力討伐　／　2 – 4 人</span></header>'+content+
      '<footer>'+actions+'</footer></article>'
  }
  private menu(message=''){
    this.phase='menu'
    const progress=storyProgress()
    const select=playableHunters.map(id=>{
      const hint=hunterUnlockHint(id,progress)
      return '<option value="'+id+'" '+(hint?'disabled':this.options?.profile.hunter===id?'selected':'')+'>'+hunters[id].name+(hint?'（未解放）':'')+'</option>'
    }).join('')
    const modes='<div class="online-modes">'+(['random','raid'] as const).map((m,i)=>
      '<button data-online="'+m+'" aria-pressed="'+(this.mode===m)+'" '+(this.invite?'disabled':'')+'><img src="./icons/'+(i?'tarunru':'bird-d')+'.webp" alt=""><span>'+
      (i?'マルチ専用討伐<small>共鳴獣・双環 ／ 試験個体</small>':'ランダム強化討伐<small>全員が解放した敵から抽選</small>')+'</span></button>').join('')+'</div>'
    this.panel(this.invite?'フレンドの部屋に参加':'オンライン討伐',modes+
      '<div class="online-fields"><label>表示名<input maxlength="12" autocomplete="off" placeholder="ハンター" value="'+esc(this.options?.profile.name??'')+'"></label>'+
      '<label>キャラクター<select name="hunter">'+select+'</select></label>'+
      '<label>危険度<select name="grade" '+(this.invite||this.mode==='raid'?'disabled':'')+'>'+['all','1','2','3','4','emperor'].map(g=>'<option value="'+g+'" '+(this.grade===g?'selected':'')+'>'+gradeName(g)+'</option>').join('')+'</select></label></div>'+
      '<p role="status">'+esc(message||'戦闘不能は全員で3回まで。P2P接続では参加者にIPアドレスが伝わる場合があります。')+'</p>',
      btn('exit','戻る')+btn('history','戦績')+(this.invite?btn('friend','リンクから参加',true):btn('friend','部屋を作る')+btn('match','全国自動マッチング',true)))
  }
  private async click(id:string){
    this.bridge.unlock()
    const n=this.net
    if(id==='exit'){this.close();return}
    if(id==='back'||id==='cancel'){
      if(this.phase==='result'&&this.invite){
        this.invite=undefined;history.replaceState(null,'',location.pathname+location.search)
      }
      await this.reset();this.menu();return
    }
    if(id==='history'){
      const list=log()
      this.panel('オンライン戦績　'+list.filter(x=>x.win).length+'勝 ／ 直近'+list.length+'戦',
        '<div class="online-scroll">'+(list.map((x,i)=>btn('log-'+i,esc(x.boss)+'　'+x.players.length+'人　'+(x.win?'成功':'失敗')+'　'+time(x.seconds))).join('')||'討伐履歴はまだありません')+'</div>',btn('back','戻る'));return
    }
    if(id.startsWith('log-')){this.results(log()[Number(id.slice(4))],true);return}
    if(id==='retry'&&this.options){await this.reset();await this.join(this.options);return}
    if(id==='share'&&n?.room){
      const url=new URL(location.href)
      url.hash='coop='+[this.mode,this.grade,n.room.room].join('.')
      if(navigator.share)try{await navigator.share({title:'メガネハント 協力討伐',url:url.href});return}catch(e){if((e as Error).name==='AbortError')return}
      try{await navigator.clipboard.writeText(url.href);this.button('share').textContent='コピー済み'}catch{window.prompt('参加リンク',url.href)}
      return
    }
    if(id==='ready'&&n?.room){
      this.button('ready').disabled=true
      await n.update('ready',{ready:!n.room.members.find(m=>m.id===n.room!.self)?.ready});return
    }
    if(id==='depart'&&n?.room&&n.host&&!this.starting){
      this.starting=true;this.button('depart').disabled=true
      const pool=n.room.pool!,members=n.room.members.map(m=>m.id)
      const chosen=pool[Math.floor(Math.random()*pool.length)]
      const room=await n.update('start',{members})
      if(n!==this.net)return
      const roster=room.members.map(({id,profile,ready})=>({id,profile,ready}))
      n.send({type:'prepare',chosen,roster})
      await this.prepare(chosen,roster);return
    }
    if(this.phase!=='menu')return
    const name=this.el.querySelector('input')!.value.trim()||'ハンター'
    const hunter=this.el.querySelector<HTMLSelectElement>('[name=hunter]')!.value
    if(!isHunterId(hunter)||hunterUnlockHint(hunter,storyProgress()))return
    if(id==='random'||id==='raid')this.mode=id
    this.grade=this.mode==='raid'?'all':this.el.querySelector<HTMLSelectElement>('[name=grade]')!.value
    const ids=[...catalog(this.mode,this.grade).keys()]
    const profile={name,hunter,skin:savedSkin(hunter)?.id}
    this.options={mode:this.mode,grade:this.grade,profile,ids,listed:id==='match',room:this.invite}
    if(id==='random'||id==='raid'){this.menu();return}
    if(!ids.length){this.menu('この危険度では解放済みの単体クエストがありません');return}
    await this.join(this.options)
  }
  private button(id:string){return this.el.querySelector<HTMLButtonElement>('[data-online="'+id+'"]')!}
  private async join(options:Join){
    this.phase='lobby';this.since=performance.now();this.cancelled=false
    this.panel((this.mode==='raid'?'マルチ専用討伐':'ランダム強化討伐')+'　'+gradeName(this.grade),
      '<div class="online-party"></div><p role="status">接続中…</p>',
      btn('cancel','キャンセル')+btn('share','リンク共有')+btn('ready','準備完了',true)+btn('depart','出発',true))
    for(const key of ['share','ready','depart'])this.button(key).hidden=true
    const n:Network=this.net=new Network(()=>this.refresh(),(id,p)=>this.receive(id,p),id=>{
      if(n.host&&this.final)this.battling?.sendResult(this.final,id)
      else if(n.host&&this.phase==='waiting')this.launch()
      else if(this.active&&n.host)this.active.resync(id)
      if(this.phase==='waiting'&&!n.host)n.send({type:'loaded'})
    },msg=>{if(this.net===n)this.error(msg)})
    try{await n.join(options)}catch(err){if(this.net===n)throw err}
  }
  private refresh(){
    const n=this.net,r=n?.room
    if(!n||!r||this.phase!=='lobby')return
    const me=r.members.find(m=>m.id===r.self)!
    this.el.querySelector('.online-party')!.innerHTML=r.members.map((m,i)=>{
      const link=n.peers.get(m.id)
      return '<div><b>0'+(i+1)+'</b> '+esc(m.profile.name)+(m.id===r.self?'（自分）':'')+'<small>'+hunters[m.profile.hunter].name+'</small><small>'+
        (m.id===r.host?'ホスト':link?.ready?Math.round(link.rtt)+' ms':link?'接続中':'')+'</small><em>'+(m.ready?'準備完了':'準備中')+'</em></div>'
    }).join('')
    const status=this.el.querySelector('p')!
    const slow=[...n.peers.values()].some(l=>l.rtt>450)
    status.textContent=r.members.length+' / 4人　'+(n.warning||(slow?'遅延が大きいため回線の変更を推奨':r.members.length===1?
      performance.now()-this.since>30000?'募集継続中。リンク共有でも参加できます':'仲間を募集中…':!n.connected?'P2P接続中…':n.host?'全員の準備が完了したら出発できます':'ホストの出発を待っています'))
    this.button('share').hidden=false
    const ready=this.button('ready'),depart=this.button('depart')
    ready.hidden=false;ready.disabled=r.started||!n.connected;ready.textContent=me.ready?'準備を解除':'準備完了'
    depart.hidden=!n.host;depart.disabled=this.starting||r.members.length<2||!n.connected||!r.members.every(m=>m.ready)
    if(r.pool?.length===1){const data=catalog(this.mode,this.grade).get(r.pool[0]);if(data)warmQuestModels([data.model])}
  }
  private receive(id:string,p:Packet){
    const n=this.net
    if(!n)return
    if(n.host){
      if(!this.roster.some(m=>m.id===id))return
      if(p.type==='ack'){this.acknowledged.add(id);return}
      if(p.type==='loaded'){this.loaded.add(id);this.launch();return}
      if(p.type==='resync'){this.active?.resync(id);return}
      if(p.type==='neutral'){this.active?.seats.find(s=>s.id===id)?.c.clear();return}
    }else{
      if(p.type==='end'&&this.phase==='result'){n.send({type:'ack'});return}
      if(p.type==='prepare'&&this.phase==='lobby'){
        void this.prepare(String(p.chosen),p.roster as Member[]).catch(e=>this.error(e));return
      }
      if(p.type==='go'&&this.phase==='waiting'){this.start(Number(p.at)-(n.upstream?.offset??0));return}
      if(p.type==='cancel'){this.error('ホストが討伐を中断した');return}
    }
    if(this.phase==='live'||this.phase==='waiting')this.battling?.receive(id,p)
  }
  private async prepare(chosen:string,members:Member[]){
    const n=this.net!,room=n.room!
    const data=catalog(this.mode,this.grade).get(chosen)
    if(!data||!Array.isArray(members)||members.length<2||members.length>4||
       new Set(members.map(m=>m.id)).size!==members.length||members[0].id!==room.host||
       !members.some(m=>m.id===room.self&&m.profile.hunter===this.options!.profile.hunter)||
       !members.every(m=>room.members.some(o=>o.id===m.id&&o.profile.hunter===m.profile.hunter)))throw Error('参加者情報が一致しない')
    this.phase='loading';this.roster=members
    this.panel(esc(data.name),'<p>フィールドと全員のモデルを読み込んでいます…</p>',btn('cancel','中断'))
    this.timeout=window.setTimeout(()=>this.error('全員の準備を確認できなかった'),95000)
    const loading=this.bridge.prepare(scaled(data,members.length),members)
    this.pending=loading
    const {players,boss}=await loading
    if(this.cancelled||this.net!==n)return
    this.battling=new Hunt(boss,players,members,this.bridge.input,n,this.bridge.fx,r=>this.finish(r),msg=>this.error(msg))
    this.bridge.scene.add(this.battling.stage.root)
    this.phase='waiting';this.loaded.add(room.self)
    this.el.querySelector('p')!.textContent='全員の読み込みを待っています…'
    if(n.host)this.launch();else n.send({type:'loaded'})
  }
  private launch(){
    if(!this.net?.host||!this.net.connected||this.phase!=='waiting'||!this.roster.every(m=>this.loaded.has(m.id))||this.deadline)return
    const at=performance.now()+1600
    this.net.send({type:'go',at})
    this.start(at)
  }
  private start(at:number){
    if(!Number.isFinite(at)||Math.abs(at-performance.now())>5000){this.error('時刻を合わせられなかった');return}
    clearTimeout(this.timeout);this.deadline=at
    this.el.querySelector('p')!.textContent='準備完了　まもなく討伐開始'
    this.timeout=window.setTimeout(()=>{
      const hunt=this.battling
      if(!hunt||this.phase!=='waiting')return
      this.phase='live';this.el.hidden=true
      this.bridge.begin(hunt.me.b,this.roster.find(m=>m.id===hunt.me.id)!)
      if(!this.net?.host&&hunt.me.b.flare)this.bridge.input.flareInput=()=>false
      this.hud.innerHTML='<div class="online-meter"></div><div class="online-allies"></div>'+hunt.seats.map(()=>'<span></span>').join('')
      if(import.meta.env.DEV)Object.assign(window,{coopTest:hunt})
    },Math.max(0,at-performance.now()))
  }
  draw(){
    const h=this.active
    if(!h||performance.now()-this.lastHud<55)return
    this.lastHud=performance.now()
    const remaining=Math.max(0,2-h.deaths),c=this.bridge.camera
    this.hud.children[0].textContent=time(h.seconds)+'　復活 '+remaining+'　'+(h.net.connected?h.lag+' ms':'再接続中')+
      (h.me.down?'　観戦中・復活まで '+Math.max(0,Math.ceil(h.me.down-h.seconds))+'秒':'')
    this.hud.children[1].innerHTML=h.seats.map((p,i)=>{
      const m=this.hud.children[i+2] as HTMLElement
      m.hidden=true
      if(p===h.me)return ''
      this.pos.copy(p.b.p);this.pos.y+=2.3;this.pos.project(c)
      if(!p.away&&!p.down&&Math.abs(this.pos.x)<1&&Math.abs(this.pos.y)<1&&Math.abs(this.pos.z)<1){
        m.textContent='◆ '+p.profile.name;m.hidden=false
        m.style.left=(50+50*this.pos.x)+'%';m.style.top=(50-50*this.pos.y)+'%'
      }
      return '<div>'+esc(p.profile.name)+' · '+hunters[p.profile.hunter].name+'　'+esc(p.away?'切断':p.down?'戦闘不能':p.status.slice(0,9))+
        '<i style="width:'+Math.min(100,100*p.b.hp/p.b.weapon.hp)+'%"></i></div>'
    }).join('')
  }
  private finish(result:Result){
    if(this.phase==='result')return
    this.phase='result';this.hud.replaceChildren();this.bridge.result(result.win)
    this.bridge.input.enabled=false
    try{localStorage.setItem(historyKey,JSON.stringify([result,...log()].slice(0,50)))}catch{}
    this.results(result)
    const n=this.net!
    if(n.host){
      this.final=result
      this.retryEnd=window.setInterval(()=>{
        const missing=this.roster.filter(m=>m.id!==n.room?.self&&!this.acknowledged.has(m.id))
        if(!missing.length){clearInterval(this.retryEnd);n.close();return}
        for(const m of missing)this.battling?.sendResult(result,m.id)
      },1100)
      this.timeout=window.setTimeout(()=>{clearInterval(this.retryEnd);n.close()},28000)
    }else{
      n.complete();n.send({type:'ack'})
      this.timeout=window.setTimeout(()=>n.close(),4000)
    }
  }
  private results(r:Result,past=false){
    const total=r.players.reduce((n,p)=>n+p.stats.damage,0)
    this.panel((r.win?'討伐成功':'討伐失敗')+'　'+esc(r.boss)+'　'+time(r.seconds),
      '<div class="online-scroll"><table><thead><tr><th>参加者</th><th>与ダメージ</th><th>貢献率</th><th>被弾量</th><th>ジャスガ</th><th>回避</th><th>回復</th><th>異常</th><th>部位</th><th>力尽き</th><th>最大</th></tr></thead><tbody>'+
      r.players.map(({profile:p,stats:s})=>'<tr><th>'+esc(p.name)+'<small>'+esc(hunters[p.hunter]?.name)+'</small></th>'+
        [s.damage,Math.round(s.damage*100/Math.max(1,total))+'%',s.taken,s.guards,s.dodges,s.heals,s.status,s.parts,s.deaths,s.best].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+
      '</tbody></table></div><p>個人のオンライン戦績のみ。部位は試験個体の核に与えたダメージ。</p>',
      btn('exit','タイトル')+(past?btn('history','戦績に戻る'):btn('back','再募集へ',true)))
  }
  leave(){
    if(this.active&&window.confirm('討伐を離脱しますか？'+(this.net?.host?' 全員の討伐が中断されます。':'')))this.close()
  }
  private error(err:unknown){
    if(this.closed||this.cancelled||this.phase==='result')return
    console.warn('online',err)
    const message=/room unavailable/.test(String(err))?'満員・出発済み・解放状況の不一致を確認してください':
      /ホスト|接続|終了|準備|時刻/.test(String(err))?String(err):'通信または読み込みに失敗しました'
    void this.reset().then(()=>{if(!this.closed)this.panel('討伐中断','<p>'+esc(message)+'</p>',btn('back','戻る')+btn('retry','再試行',true))})
  }
  private async reset(){
    this.cancelled=true;clearTimeout(this.timeout);clearInterval(this.retryEnd);this.final=undefined;this.acknowledged.clear()
    if(this.net?.host&&this.phase!=='result')this.net.send({type:'cancel'})
    this.net?.close();this.net=undefined
    this.hud.replaceChildren()
    this.battling?.close();this.battling=undefined
    this.phase='menu';this.loaded.clear();this.roster=[];this.starting=false;this.deadline=0
    if(this.pending){await this.pending.catch(()=>{});this.pending=undefined;this.bridge.release()}
    warmQuestModels([])
    if(import.meta.env.DEV)Reflect.deleteProperty(window,'coopTest')
  }
  private close(){
    this.closed=true
    window.removeEventListener('pagehide',this.hide);window.removeEventListener('online',this.resume);document.removeEventListener('visibilitychange',this.resume)
    if(this.invite)history.replaceState(null,'',location.pathname+location.search)
    void this.reset().then(()=>{this.el.remove();this.hud.remove();this.bridge.exit()})
  }
}
