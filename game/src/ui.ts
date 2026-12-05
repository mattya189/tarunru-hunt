import { publicPremieres } from './movies/premiere'
import { sniper as sniperConfig, sniperDistanceScale, sniperShot } from './sniper/combat'
import { huntMovies } from './movies/catalog'
import { mimicMaxPoints } from './mimic/combat'
import { megane } from './mimic/meganesama'
import { guildQuestAvailable, guildRanks, guildStories, keyCompletion, promotionRank, storyProgress, type GuildProgress, type GuildQuest, type GuildStory } from './guild'
import { fieldFor } from './fields'
import type { MonsterData } from './config'
import type { Battle } from './battle'
import type { BattleAudio } from './battle-audio'
import { maxEnergy } from './flare/combat'
import { bloodCost, lowHealthPower, markCost, maxMarkStacks, maxSoul } from './reaper/combat'
import { clamp } from './math'
import { MascuteBattle } from './mascute/battle'
import { moves as ghostMoves, multiples, royalIds } from './mascute/config'
import { MakuaBattle } from './makua/battle'
import { EmperorShoreTrioBattle } from './emperor-mr4/battle'
import { UtsumaniaBattle } from './utsumania/battle'
import { bestClearTime } from './clear-times'
import { darkFlareWon, hunterSkins, skinReward, skinUnlocked } from './hunter-skins'
import { hunterSelection } from './hunter-selection'
import { mountControlsGuide } from './controls-guide'
import { darkFlareExtraQuest, darkFlareOnslaughtQuest, difficultyInfo, isRankedQuest, onslaughtQuests, onslaughtUnlocked, quests, questIcons } from './quests'
import { listScores, monsterPlayerCounts, playableHunters, rankedHunters, rankingTime, saveScore, type HunterId, type RankingRun } from './rankings'

const select = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export type Screen = 'quest-menu' | 'stories' | 'events' | 'onslaughts' | 'guild' | 'loading' | 'intro' | 'title' | 'skins' | 'hunters' | 'quest' | 'quest-guide' | 'paused' | 'settings' | 'help' | 'victory' | 'failure' | 'error' | 'rankings' | 'boss-rankings' | 'control-menu' | 'layout' | 'joystick' | 'movies' | 'movie'
export type Command = 'extra-accept' | 'extra-decline' | 'quest-menu' | 'normal-entry' | 'story-prev' | 'story-next' | 'guild' | 'hunter-back' | 'start' | 'deploy' | 'resume' | 'title' | 'settings' | 'help' | 'back' | 'retry' | 'refresh' | 'event' | 'onslaught' | 'skins' | 'quest' | 'quest-guide' | 'rankings' | 'boss-rankings' | 'ranking-back' | 'control-menu' | 'layout' | 'joystick' | 'movies' | 'movie-exit'
export type Quality = 'low' | 'medium' | 'high'
export type ClearResult = { time: number; previousBest?: number }
type MenuState={equippedSkin?:string;changingSkin?:boolean;skinMessage?:string;guildProgress?:GuildProgress;guildRank?:number;guildStory?:GuildStory;storyIndex?:number;guildQuest?:GuildQuest;previewHunter?:HunterId;guildResult?:string;extraOffered?:'veteran'|'dark-flare';extraHunt?:'veteran'|'dark-flare';extraWon?:boolean}
const hunterLabels: Record<HunterId,string> = {tachi:'太刀',greatsword:'大剣',flare:'魔法使い',reaper:'死神',prankster:'スケベなガキ',mimic:'ミミック',sniper:'スナイパー',naganotama:'長野玉'}
const playerCountFormat = new Intl.NumberFormat('ja-JP')
const qualityLabels: Record<Quality,string> = {low:'低',medium:'中',high:'高'}
const clock = (seconds: number) => {
  seconds=Math.floor(seconds)
  return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`
}

export class Interface {
  private readonly ghostHud=select('mascute-hud')
  private readonly ghostNote=select('mascute-note')
  private readonly ghostProgress=select('mascute-progress')
  private readonly ghostIcons=Array.from(select('mascute-souls').children)
  private readonly ghostCounts=Array.from(select('mascute-count').children)
  private readonly makuaHud=select('makua-hud')
  private readonly makuaPride=select('makua-pride')
  private readonly makuaForm=select('makua-form')
  private readonly makuaValue=select('makua-value')
  private readonly curseHud=document.getElementById('curse-hud')!
  private readonly curseMarks=document.getElementById('curse-marks')!
  private readonly curseState=document.getElementById('curse-state')!
  private readonly curseFill=document.getElementById('curse-fill')!
  private menu=select('menu')
  private panel=select('panel')
  private hud=select('hud')
  private touch=select('touch')
  private hp=select('hp')
  private stamina=select('stamina')
  private flareStatus=select('flare-status')
  private energy=select('energy')
  private energyValue=select('energy-value')
  private skillButton=document.querySelector<HTMLButtonElement>('[data-action="skill"]')!
  private markButton=document.querySelector<HTMLButtonElement>('[data-action="mark"]')!
  private markStatus=this.markButton.querySelector('small')!
  private skillLabel=this.skillButton.firstChild!
  private skillTimer=this.skillButton.querySelector('small')!
  private dodgeButton=document.querySelector<HTMLButtonElement>('[data-action="dodge"]')!
  private attackButton=document.querySelector<HTMLButtonElement>('[data-action="attack"]')!
  private specialButton=document.querySelector<HTMLButtonElement>('[data-action="charge"]')!
  private potionButton=select<HTMLButtonElement>('potion')
  private potionLabel=this.potionButton.querySelector('span')!
  private potionCount=this.potionButton.querySelector('small')!
  private keyHint=select('key-hint')
  private bossName=select('boss-name')
  private bossHp=select('boss-hp')
  private attention=select('attention')
  private attentionFill=select('attention-fill')
  private attentionValue=select('attention-value')
  private mudPower=select('mud-power')
  private mudFill=select('mud-fill')
  private mudValue=select('mud-value')
  private mudDirty=select('mud-dirty')
  private mudTime=select('mud-time')
  private secondBoss=select('second-boss-status')
  private secondBossName=select('second-boss-name')
  private secondBossHp=select('second-boss-hp')
  private thirdBoss=select('third-boss-status')
  private thirdBossName=select('third-boss-name')
  private thirdBossHp=select('third-boss-hp')
  private callout=select('callout')
  private rage=select('rage')
  private charge=select('charge-meter')
  private banner=select('quest-banner')
  private current: Screen | null = null
  private guildScroll=new Map<string,number>()
  private closeControlsGuide?:()=>void
  private cache = new Map<HTMLElement,string>()

  constructor(private data: MonsterData, private coarse: boolean, private send: (command: Command) => void, private onQuality: (quality: Quality) => void, private audio:BattleAudio, private chooseHunter:(id:string)=>void, private chooseSkin:(id:string)=>void, private chooseGuildQuest:(id:string)=>void, private chooseGuildRank:(rank:number)=>void, private chooseGuildStory:(id:string)=>void, private chooseSpecialQuest:(id:string)=>void, private chooseMovie:(id:string)=>void) {
    document.documentElement.classList.toggle('coarse',coarse)
    this.panel.addEventListener('input',event=>{
      const slider=event.target as HTMLInputElement
      const bus=slider.dataset.volume
      if(bus!=='bgm' && bus!=='sfx') return
      this.audio.setVolume(bus,slider.valueAsNumber)
      const display=this.panel.querySelector<HTMLOutputElement>(`output[for="${slider.id}"]`)
      if(display) display.value=`${this.audio.volume(bus)}%`
    })
    this.panel.addEventListener('click',e => {
      const button=(e.target as HTMLElement).closest<HTMLButtonElement>('button')
      if (!button || button.getAttribute('aria-disabled')==='true') return
      if (button.dataset.story) this.chooseGuildStory(button.dataset.story)
      if (button.dataset.eventQuest) this.chooseSpecialQuest(button.dataset.eventQuest)
      if (button.dataset.onslaughtQuest) this.chooseSpecialQuest(button.dataset.onslaughtQuest)
      if (button.dataset.guildView) {
        const detail=button.closest('.guild-detail')!
        for(const tab of detail.querySelectorAll<HTMLButtonElement>('[data-guild-view]')) {
          tab.setAttribute('aria-pressed',String(tab===button))
        }
        for(const view of detail.querySelectorAll<HTMLElement>('[data-guild-content]')) {
          view.hidden=view.dataset.guildContent!==button.dataset.guildView
        }
        detail.querySelector('.guild-detail-copy')!.scrollTop=0
      }
      if (button.dataset.guildQuest) this.chooseGuildQuest(button.dataset.guildQuest)
      if (button.dataset.guildRank) this.chooseGuildRank(Number(button.dataset.guildRank))
      if (button.dataset.skin) this.chooseSkin(button.dataset.skin)
      if (button.dataset.hunter) this.chooseHunter(button.dataset.hunter)
      if (button.dataset.movie) this.chooseMovie(button.dataset.movie)
      if (button.dataset.cmd) this.send(button.dataset.cmd as Command)
      if (button.dataset.quality) {
        this.onQuality(button.dataset.quality as Quality)
        for (const el of this.panel.querySelectorAll<HTMLButtonElement>('[data-quality]')) el.setAttribute('aria-pressed',String(el===button))
      }
      if (button.dataset.bgm) {
        this.audio.setEnabled(button.dataset.bgm==='on')
        for(const el of this.panel.querySelectorAll<HTMLButtonElement>('[data-bgm]')) el.setAttribute('aria-pressed',String(el===button))
      }
    })
  }
  selectMonster(data:MonsterData) {
    this.data=data
  }
  show(screen: Screen | null, quality: Quality, battle?: Battle, error?: string, run?:RankingRun, result?:Promise<number|null>, hunter:HunterId='greatsword', clear?:ClearResult, state:MenuState={}) {
    const oldGuildList=this.current==='guild'?this.panel.querySelector<HTMLElement>('.guild-list'):null
    if(oldGuildList?.dataset.scrollKey) this.guildScroll.set(oldGuildList.dataset.scrollKey,oldGuildList.scrollTop)
    const refreshingHunters=this.current==='hunters' && screen==='hunters'
    this.closeControlsGuide?.()
    this.closeControlsGuide=undefined
    this.current=screen
    this.menu.hidden=!screen || screen==='layout' || screen==='intro' || screen==='movie'
    this.menu.dataset.screen=screen??''
    document.body.dataset.screen=screen??'battle'
    const watching=screen==='movie'
    select('movie-toolbar').hidden=!watching
    this.hud.hidden=!!screen && screen!=='paused' && screen!=='layout' && !watching
    this.hud.inert=screen==='layout'
    this.touch.hidden=!!screen && screen!=='layout' && !watching
    this.touch.inert=watching
    this.touch.classList.toggle('keyboard-only',!this.coarse && screen!=='layout' && !watching)
    const flare=!!battle?.flare && (!screen || screen==='paused' || watching)
    const reaper=!!battle?.reaper && (!screen || screen==='paused' || watching)
    const mimic=!!battle?.mimic && (!screen || screen==='paused' || watching)
    const prankster=!!battle?.prankster && (!screen || screen==='paused' || watching)
    const sniper=!!battle?.sniper && (!screen || screen==='paused' || watching)
    const tachi=!!battle?.tachi && (!screen || screen==='paused' || watching)
    this.flareStatus.classList.toggle('tachi-status',tachi)
    this.specialButton.classList.remove('tachi-ready')
    const tama=!!battle?.naganotama && (!screen || screen==='paused' || watching)
    this.flareStatus.hidden=!flare && !reaper && !mimic && !sniper && !tama && !tachi
    this.flareStatus.classList.toggle('tama-status',tama)
    this.specialButton.hidden=tama
    this.write(this.dodgeButton,'回避')
    this.dodgeButton.removeAttribute('aria-label')
    this.dodgeButton.removeAttribute('aria-disabled')
    this.skillButton.classList.toggle('tama-button',tama)
    this.flareStatus.classList.toggle('sniper-status',sniper)
    this.energy.setAttribute('aria-label',tachi?'剣気':tama?'劇毒フィールド':sniper?'射撃チャージ':mimic?'召喚ポイント':reaper?'魂ゲージ':'エネルギー')
    this.hp.classList.toggle('reaper-danger',false)
    this.skillButton.hidden=reaper
    this.markButton.hidden=!reaper
    this.markButton.removeAttribute('aria-disabled')
    this.markButton.removeAttribute('aria-label')
    this.markButton.classList.remove('mark-active','mark-full')
    this.write(this.markStatus,'HP 7%消費')
    this.specialButton.classList.toggle('reaper-button',reaper)
    this.specialButton.classList.toggle('sniper-button',sniper)
    delete this.specialButton.dataset.sniperLabel
    this.specialButton.classList.remove('soul-full','blood-active')
    this.specialButton.style.removeProperty('--soul')
    this.specialButton.removeAttribute('aria-label')
    this.skillLabel.textContent=tachi?'見切り':tama?'劇毒':sniper?'仕切り直し':mimic?'メガネ様':prankster?'爆竹貼り':flare?'残火':'踏み込み'
    this.skillButton.setAttribute('aria-label',tachi?'見切り斬り':tama?'劇毒フィールド、長押し':sniper?'仕切り直し':mimic?'メガネ様':prankster?'爆竹貼り':flare?'残火跳び':'踏み込み斬り')
    this.write(this.skillTimer,'')
    this.skillButton.removeAttribute('aria-disabled')
    this.attackButton.innerHTML=tachi?'三連<br>斬り':tama?'眼鏡光線<small>長押し</small>':sniper?'速射':mimic?'噛みつき':reaper?'大鎌<small>長押し吸血</small>':prankster?'パチンコ':flare?'魔弾':'斬撃'
    if(reaper) this.attackButton.setAttribute('aria-label','大鎌。長押しで魂啜り')
    else this.attackButton.removeAttribute('aria-label')
    this.specialButton.innerHTML=tachi?'断月斬':sniper?'<span>見極め<br>ショット</span><small>長押し</small>':mimic?'大噛みつき<small>長押し</small>':reaper?'血装<small>HP 10%消費</small>':prankster?'デカ玉撃ち<small>長押し</small>':flare?'フレア':'溜め斬り<small>長押し</small>'
    this.cache.delete(this.specialButton)
    this.specialButton.classList.toggle('flare-button',flare)
    this.specialButton.removeAttribute('aria-disabled')
    this.skillButton.classList.remove('firecracker-armed','firecracker-ready')
    this.skillButton.classList.toggle('mimic-return',mimic)
    delete this.skillButton.dataset.technique
    this.keyHint.textContent=tachi?'WASD 移動　 J 三連斬り／回避後に抜刀一閃　 K 断月斬　 E 見切り　 Space 回避　 L ガード　 H 回復薬　 Q 照準':tama?'WASD 移動　 J 眼鏡光線（長押し）　 E 劇毒フィールド（長押し）　 Space 回避／毒噴き　 L ガード　 H 回復薬　 Q 照準':sniper?'WASD 移動　 J 速射　 K 見極めショット（発射後はタップで装填）　 E 仕切り直し　 Space 回避　 L ガード　 H 回復薬　 Q 照準':mimic?'WASD 移動　 J 噛みつき　 K 大噛みつき（長押し）　 E メガネ様　 Space 回避　 L ガード　 H 回復薬　 Q 照準':prankster?'WASD 移動　 J パチンコ　 K デカ玉撃ち（長押し）　 E 爆竹貼り　 Space 回避　 L ガード　 H 回復薬　 Q 照準':reaper?'WASD 移動　 J 大鎌（長押しで吸血）　 K 血装（長押しで死線断ち）　 R 断命の刻印　 Space 回避　 L ガード　 H 回復薬　 Q 照準':`WASD 移動　 J ${flare?'魔弾':'攻撃'}　 K ${flare?'フレア':'溜め'}　 E ${flare?'残火':'踏み込み'}　 Space 回避　 L ガード　 H 回復薬　 Q ロックオン`
    if (!screen || screen==='layout' || screen==='intro' || watching) return
    if (screen==='joystick') {
      this.panel.replaceChildren()
      return
    }
    const button = (cmd: Command, name: string, primary=false) => `<button class="${primary?'primary':'secondary'}" data-cmd="${cmd}">${name}${primary?'<span aria-hidden="true">→</span>':''}</button>`
    const volume = (bus: 'bgm' | 'sfx', label: string) => {
      const value=this.audio.volume(bus)
      return `<div class="volume-setting"><label for="volume-${bus}">${label}</label>
        <input type="range" id="volume-${bus}" data-volume="${bus}" min="0" max="100" step="1" value="${value}">
        <output for="volume-${bus}">${value}%</output></div>`
    }
    const settings = `<div class="options"><div class="settings"><span>画質</span><div role="group" aria-label="画質">${(Object.keys(qualityLabels) as Quality[]).map(q=>`<button data-quality="${q}" aria-pressed="${q===quality}">${qualityLabels[q]}</button>`).join('')}</div></div>
      <div class="settings bgm-settings"><span>戦闘BGM</span><div role="group" aria-label="戦闘BGM"><button data-bgm="on" aria-pressed="${this.audio.enabled}">あり</button><button data-bgm="off" aria-pressed="${!this.audio.enabled}">なし</button></div></div>
      <div class="volume-settings">${volume('bgm','BGM音量')}${volume('sfx','効果音音量')}</div></div>`
    if (screen==='loading') this.panel.innerHTML='<div class="eyebrow">MEGANE HUNT</div><h1>メガネハント</h1><p role="status">闘技場を読み込み中…</p><div class="loading-line"></div>'
    if (screen==='title') this.panel.innerHTML=`
      <div class="title-heading"><div class="eyebrow">3D モンスター討伐</div><h1>メガネ<em>ハント</em></h1></div>
      <div class="menu-actions title-actions">${button('quest-menu','クエスト',true)}${button('skins','ハンタースキン')}${button('rankings','世界ランキング')}${button('help','操作方法')}${button('control-menu','操作配置')}${button('settings','オプション')}${button('movies','ムービー')}</div>`
    if (screen==='movies') {
      const cards=(intro:boolean)=>publicPremieres().filter(movie=>!!movie.bossIds===intro).map(movie=>`<button type="button" class="secondary movie-card" data-movie="${movie.id}">
          <img src="${import.meta.env.BASE_URL}icons/${movie.icon}.webp" alt="">
          <span><strong>${movie.title}</strong><small>${movie.note}</small></span>
        </button>`).join('')
      this.panel.innerHTML=`
      <header class="movies-heading"><div><h2>ムービー</h2><p>登場ムービーと討伐リプレイ</p></div>${button('title','戻る')}</header>
      <p class="movie-note">登場ムービー</p>
      <div class="movie-list" aria-label="登場ムービー">${cards(true)}</div>
      <p class="movie-note">地球侵略編の討伐ムービー</p>
      <div class="movie-list" aria-label="戦闘デモ">${cards(false)}</div>
      <p class="movie-note">絶望襲来「神頂に集う三つの災厄」</p>
      <div class="movie-list" aria-label="討伐ムービー">
        ${huntMovies.map(movie=>`<button type="button" class="secondary movie-card" data-movie="${movie.id}">
          <img src="${import.meta.env.BASE_URL}hunters/${movie.hunter}.webp" alt="">
          <span><strong>${movie.name} · ${movie.style}</strong><small>${rankingTime(Math.floor(movie.ticks*1000/60))}</small></span>
        </button>`).join('')}
      </div>
      <small class="movie-note">自動操作で収録したクリア重視の実戦リプレイ。</small>`
    }
    if (screen==='quest-menu') this.panel.innerHTML=`
      <h2>クエスト</h2>
      <div class="difficulty-list quest-modes">
        <button class="secondary difficulty-button" data-cmd="normal-entry"><strong>通常クエスト</strong><span>ストーリーを選ぶ</span></button>
        <button class="secondary difficulty-button" data-cmd="onslaught"><strong>絶望襲来</strong><span>高難度討伐・タイムランキング</span></button>
        <button class="secondary difficulty-button" data-cmd="event"><strong>イベントクエスト</strong><span>特別な討伐依頼・クリア報酬</span></button>
      </div>
      <div class="menu-actions">${button('title','戻る')}</div>`
    if (screen==='events') this.panel.innerHTML=`
      <h2>イベントクエスト</h2>
      <div class="difficulty-list">
        ${quests.filter(quest=>quest.event).map(quest=>`<button class="secondary difficulty-button" data-event-quest="${quest.monster.id}">
          <strong>${difficultyInfo[quest.difficulty].name} ${quest.name}</strong>
          <span>${(quest.targets??[quest.monster.name]).join('・')} · ${fieldFor(quest.monster.fieldId).name}</span>
        </button>`).join('')}
      </div>
      <div class="menu-actions">${button('quest-menu','戻る')}</div>`
    if (screen==='onslaughts') this.panel.innerHTML=`
      <h2>絶望襲来</h2>
      <div class="difficulty-list">
        ${onslaughtQuests.map(quest=>{
          const available=onslaughtUnlocked(quest,!!state.extraWon,darkFlareWon())
          if(quest===darkFlareOnslaughtQuest&&!available) return '<button class="secondary difficulty-button" data-locked-onslaught disabled><strong>？？？？</strong></button>'
          return `<button class="secondary difficulty-button" data-onslaught-quest="${quest.monster.id}" data-difficulty="${quest.difficulty}" ${available?'':'disabled'}>
            <strong>${difficultyInfo[quest.difficulty].name} ${quest.name}</strong>
            <span>${available?fieldFor(quest.monster.fieldId).name:'解放条件：エクストラクエストで歴戦のレボテンシを討伐'}</span>
          </button>`
        }).join('')}
      </div>
      <div class="menu-actions">${button('quest-menu','戻る')}</div>`
    if (screen==='stories') {
      const index=state.storyIndex??0
      const story=guildStories[index]
      this.panel.innerHTML=`
      <div class="story-header"><h2>ストーリー選択</h2>${button('quest-menu','戻る')}</div>
      <div class="story-picker">
        <button class="secondary story-arrow" data-cmd="story-prev" aria-label="前のストーリー">&lt;</button>
        <div class="story-list" aria-live="polite">
          <button class="secondary story-card ${story.cover?'':'story-card-no-cover'}" data-story="${story.id}" aria-labelledby="story-${story.id}">
            ${story.cover?`<img src="${import.meta.env.BASE_URL+story.cover}" alt="" width="585" height="640">`:''}
            <span class="story-card-copy"><strong id="story-${story.id}">${story.title}</strong><span>${story.synopsis}</span></span>
          </button>
        </div>
        <button class="secondary story-arrow" data-cmd="story-next" aria-label="次のストーリー">&gt;</button>
      </div>
      <small class="story-count">${index+1} / ${guildStories.length}</small>`
    }
    if (screen==='skins') {
      const option=(id:string,name:string,available:boolean)=>{
        const equipped=id===(state.equippedSkin??'default')
        const description=equipped?'装備中':available?'装備する':'「サボテンの逆襲」クリアで解放'
        return `<button class="secondary difficulty-button" data-skin="${id}" aria-pressed="${equipped}" ${available && !state.changingSkin?'':'disabled'}><strong>${name}</strong><span>${description}</span></button>`
      }
      this.panel.innerHTML=`<h2>ハンタースキン</h2>
        <div class="difficulty-list">${option('default','標準',true)}${hunterSkins.map(skin=>option(skin.id,skin.name,skinUnlocked(skin))).join('')}</div>
        <p class="skin-message" role="status">${state.changingSkin?'読み込み中…':state.skinMessage||'大剣ハンターの見た目を変更できる。'}</p>
        <div class="menu-actions">${button('title','戻る')}</div>`
      if(state.changingSkin) this.panel.querySelector<HTMLButtonElement>('[data-cmd=title]')!.disabled=true
    }
    const icon=(quest:(typeof quests)[number])=>{
      const icons=questIcons(quest)
      return icons.length>1
        ? `<span class="quest-icon duo-quest-icon ${icons.length===3?'trio-quest-icon':''}" aria-hidden="true">${icons.map(src=>`<img src="${src}" alt="">`).join('')}</span>`
        : `<img class="quest-icon" src="${icons[0]}" alt="">`
    }
    const extra=state.extraHunt
    const onslaught=onslaughtQuests.find(quest=>quest.monster.id===this.data.id)
    const selected=state.guildQuest?.hunt??onslaught??(this.data.id===darkFlareExtraQuest.monster.id?darkFlareExtraQuest:quests.find(quest=>quest.monster.id===this.data.id))!
    const event=selected?.event
    const ranked=!!selected && !extra && isRankedQuest(selected)
    const reward=event?skinReward(selected.monster.id):undefined
    const progress=state.guildProgress??{rank:1,cleared:[]}
    if (screen==='hunters') {
      const preview=state.previewHunter??hunter
      const oldRoster=refreshingHunters?this.panel.querySelector('.hunter-roster'):null
      const oldDetail=refreshingHunters?this.panel.querySelector('.hunter-detail'):null
      const sameHunter=oldRoster?.querySelector('[aria-pressed="true"]')?.getAttribute('data-hunter')===preview
      const rosterScroll=oldRoster?.scrollTop??0
      const detailScroll=oldDetail?.scrollTop??0
      const active=document.activeElement
      const focus=refreshingHunters && active instanceof HTMLButtonElement && this.panel.contains(active)
        ? ['data-hunter','data-skin','data-cmd'].flatMap(attr=>{
          const value=active.getAttribute(attr)
          return value?[`[${attr}="${value}"]`]:[]
        })[0] : undefined
      this.panel.innerHTML=hunterSelection({
        hunter:preview,progress:storyProgress(state.guildStory,progress),questName:state.guildQuest?.title??selected.name,
        equippedSkin:state.equippedSkin,changingSkin:state.changingSkin,skinMessage:state.skinMessage,
      })
      this.panel.querySelector('.hunter-roster')!.scrollTop=rosterScroll
      if(sameHunter) this.panel.querySelector('.hunter-detail')!.scrollTop=detailScroll
      if(focus) this.panel.querySelector<HTMLElement>(focus)?.focus({preventScroll:true})
      if(!refreshingHunters) this.panel.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})
    }
    if (screen==='guild' && state.guildStory) {
      const story=state.guildStory
      const rank=state.guildRank??progress.rank
      const scrollKey=`${story.id}/${rank}`
      const targets=(quest:GuildQuest)=>(quest.hunt.targets??[quest.hunt.name]).join('・')
      const available=story.quests.filter(quest=>quest.rank===rank && guildQuestAvailable(quest,progress,story))
      const quest=state.guildQuest
      const keys=keyCompletion(rank,progress,story)
      const earth=story.id==='earth-invasion'
      const hasEmergency=story.quests.some(item=>item.rank===rank&&item.emergency)
      const emergency=available.find(quest=>quest.emergency)
      const emergencyCleared=emergency && progress.cleared.includes(emergency.id)
      const rewardText=(quest:GuildQuest)=>{
        const promotion=promotionRank(quest,story)
        if(promotion) return `MR${promotion}昇格（初回）`
        if(quest.emergency) return earth?'ストーリー進行':quest.rank===4?'密林の封印跡を確保（初回）':'監視塔への道を確保（初回）'
        if(earth || quest.rank===4) return hasEmergency?'緊急解放に必要':'—'
        return quest.rank===1?'MR1全クリアでキャラ解放':quest.rank===2?'キー2件でミミック解放':'緊急解放に必要'
      }
      const personalBest=(id:string)=>{
        const best=playableHunters.reduce<{time:number; hunter:HunterId}|undefined>((best,idForHunter)=>{
          const time=bestClearTime(id,idForHunter)
          return time!==undefined && (!best || time<best.time)?{time,hunter:idForHunter}:best
        },undefined)
        return best?`${rankingTime(best.time)}（${hunterLabels[best.hunter]}）`:'未記録'
      }
      this.panel.innerHTML=`
        <div class="guild-header">
          <h2>${story.title}</h2>
          <nav class="guild-tabs" aria-label="マッチランク">${guildRanks(story).map(level=>`<button class="secondary" data-guild-rank="${level}" aria-pressed="${rank===level}" ${level>progress.rank?'disabled':''}>MR${level}</button>`).join('')}</nav>
          ${button('normal-entry','戻る')}
        </div>
        <p class="guild-progress">${emergencyCleared?'緊急クエスト クリア済み':emergency?'緊急クエスト解放':hasEmergency?`キー ${keys.cleared}/${keys.total} · どれか${keys.total}件で緊急解放`:'次の緊急クエストは未追加'}${!earth&&rank===1&&state.extraWon?' · 称号「歴戦の翼を越えし者」':''}</p>
        <div class="guild-board">
          <div class="guild-list" data-scroll-key="${scrollKey}" role="group" aria-label="クエスト一覧">
            ${available.length===0?'<p>このマッチランクのクエストは今後追加予定。</p>':''}
            ${available.map(item=>`<button class="secondary guild-row" data-guild-quest="${item.id}" data-boss="${item.hunt.monster.id}" aria-pressed="${item===quest}">
              <span class="guild-row-heading"><strong>${item.title}</strong><span>${targets(item)}</span>
                <small>${item.emergency?'緊急':'キー'}${progress.cleared.includes(item.id)?' · クリア済み':''}</small></span>
              ${icon(item.hunt)}
              <span class="guild-row-record"><span>報酬 ${rewardText(item)}</span><span>自己最速 ${personalBest(item.hunt.monster.id)}</span></span>
            </button>`).join('')}
          </div>
          <section class="guild-detail" aria-label="クエスト詳細">
            ${quest?`<div class="guild-detail-tabs" role="group" aria-label="依頼詳細の表示">
                <button class="secondary" data-guild-view="info" aria-controls="guild-info" aria-pressed="true">基本情報</button>
                <button class="secondary" data-guild-view="brief" aria-controls="guild-brief" aria-pressed="false">依頼文</button>
              </div>
              <div class="guild-detail-copy">
                <h3>${quest.title}</h3>
                <dl id="guild-info" data-guild-content="info">
                    <div><dt>フィールド</dt><dd>${fieldFor(quest.hunt.monster.fieldId).name}</dd></div>
                    <div><dt>クリア条件</dt><dd>${quest.hunt.clearCondition??targets(quest)+'を討伐'}</dd></div>
                    <div><dt>おすすめ</dt><dd>${quest.recommended?hunterLabels[quest.recommended]:'全操作キャラ'}</dd></div>
                    <div><dt>注意</dt><dd>${quest.note}</dd></div>
                  </dl>
                  <div id="guild-brief" data-guild-content="brief" hidden>
                    ${quest.brief.map(paragraph=>`<p>${paragraph}</p>`).join('')}
                  </div>
              </div>
              <div class="guild-actions">${button('boss-rankings','世界ランキング')}${button('start','キャラ選択へ',true)}</div>`
              :'<div class="guild-detail-copy"><p>クエストを選ぶと依頼詳細を表示</p></div>'}
          </section>
        </div>`
      this.panel.querySelector('.guild-list')!.scrollTop=this.guildScroll.get(scrollKey)??0
    }
    const count=(boss:string)=>`<span class="player-count" data-player-count="${boss}">集計中…</span>`
    if (screen==='rankings' || screen==='boss-rankings') {
      const dedicated=screen==='boss-rankings'
      let category=hunter
      this.panel.innerHTML=`
        <h2>世界ランキング</h2>
        <div class="ranking-filters"><div class="ranking-target">
          ${dedicated?`<div class="ranking-monster">${icon(selected)}<strong>${selected.name}</strong></div>`:`
            <select id="ranking-boss" class="ranking-field" aria-label="討伐対象">${[...quests.filter(isRankedQuest),...guildStories[0].quests.filter(q=>q.rank===4).map(q=>q.hunt),...onslaughtQuests.filter(quest=>quest!==darkFlareOnslaughtQuest||darkFlareWon())].map(quest=>
              `<option value="${quest.monster.id}"${quest.monster.id===this.data.id?' selected':''}>${quest.name}</option>`).join('')}</select>`}
          <span class="player-count-note">${count(selected.monster.id)} · 自分を除く</span>
        </div>
        <div class="ranking-hunters settings"><div role="group" aria-label="ランキングの部門">${rankedHunters.map(id=>
          `<button type="button" data-ranking-hunter="${id}" aria-pressed="${id===category}">${hunterLabels[id]}</button>`).join('')}</div></div>
        <small class="ranking-rule">一時停止中も計測</small></div>
        <div id="ranking-list" aria-live="polite"></div>
        <div class="ranking-footer">${button('ranking-back','戻る')}</div>`
      const list=select('ranking-list')
      const footer=this.panel.querySelector('.ranking-footer')!
      const boss=this.panel.querySelector<HTMLSelectElement>('#ranking-boss')
      const refresh=()=>void this.refreshRankings(boss?.value??this.data.id,category,list,footer)
      const playerCount=this.panel.querySelector<HTMLElement>('[data-player-count]')!
      const counts=monsterPlayerCounts()
      void this.showPlayerCounts([playerCount],counts)
      boss?.addEventListener('change',()=>{
        playerCount.dataset.playerCount=boss.value
        void this.showPlayerCounts([playerCount],counts)
        refresh()
      })
      const tabs=this.panel.querySelectorAll<HTMLButtonElement>('[data-ranking-hunter]')
      for(const tab of tabs) tab.addEventListener('click',()=>{
        const next=tab.dataset.rankingHunter as HunterId
        if(next===category) return
        category=next
        for(const item of tabs) item.setAttribute('aria-pressed',String(item===tab))
        refresh()
      })
      refresh()
    }
    if (screen==='quest') {
      this.panel.innerHTML=`
        <div class="quest-heading">${icon(selected)}<div><span class="quest-level">${onslaught?'絶望襲来':'イベントクエスト'} · ${difficultyInfo[selected.difficulty].name}</span><h2>${selected.name}</h2></div></div>
        <dl class="quest-facts">
          <div><dt>狩場</dt><dd>${fieldFor(selected.monster.fieldId).name}</dd></div>
          ${selected.targets?`<div><dt>討伐対象</dt><dd>${selected.targets.join('・')}</dd></div>`: ''}
          ${reward?`<div><dt>クリア報酬</dt><dd>${reward.name}${skinUnlocked(reward)?'（入手済み）':''}</dd></div>`:''}
          ${selected.clearCondition?`<div><dt>クリア条件</dt><dd>${selected.clearCondition}</dd></div>`:''}
          ${selected.eventModifier?`<div><dt>個体強化</dt><dd>${selected.eventModifier}</dd></div>`:''}
        </dl>
        ${selected.briefing?`<p class="quest-briefing">${selected.briefing}</p>`:''}
        <div class="menu-actions compact-actions">${button('start','キャラ選択へ',true)}${button('quest-guide','攻略')}${onslaught?button('boss-rankings','ランキング'):''}${button(onslaught?'onslaught':'event','戻る')}</div>`
    }
    if (screen==='quest-guide') {
      this.panel.innerHTML=`
        <h2>${selected.name}</h2>
        <div class="quest-guide-content" aria-live="polite"></div>
        <div class="selection-footer">${button('quest','戻る')}</div>`
      const content=this.panel.querySelector('.quest-guide-content')!
      const overview=`${selected.englishName?`<small>${selected.englishName}</small>`:''}
        <dl class="quest-facts">
          ${selected.species?`<div><dt>種族・属性</dt><dd>${selected.species}</dd></div>`:''}
          <div><dt>主な攻撃</dt><dd>${selected.attacks}</dd></div>
        </dl>`
      const pages=[overview]
      for(let start=0;start<selected.advice.length;start+=2) {
        pages.push(`<ul class="quest-tips">${selected.advice.slice(start,start+2).map(tip=>`<li>${tip}</li>`).join('')}</ul>`)
      }
      this.paginate(controls=>this.panel.querySelector('.selection-footer')!.append(controls),pages.length,1,0,start=>{
        content.innerHTML=pages[start]
      })
    }
    if (screen==='paused') this.panel.innerHTML=`<h2>一時停止</h2>${event?'':`<dl><div><dt>経過時間</dt><dd>${clock(battle?.elapsed??0)}</dd></div></dl>`}<div class="menu-actions">${button('resume','狩りに戻る',true)}${button('help','操作方法')}${extra?'':button('retry','再挑戦')}${state.guildQuest?button('guild','集会所へ'):''}${button('title','タイトルへ')}${button('settings','オプション')}</div>`
    if (screen==='settings') this.panel.innerHTML=`<h2>オプション</h2>${settings}<div class="menu-actions">${button('back','戻る')}</div>`
    if (screen==='control-menu') {
      this.panel.innerHTML=`<h2 tabindex="-1">操作配置</h2>
        <div class="menu-actions" role="group" aria-label="調整項目">${button('layout','ボタン配置')}${button('joystick','スティック調整')}</div>
        <div class="menu-actions">${button('back','戻る')}</div>`
      this.panel.querySelector('h2')!.focus({ preventScroll:true })
    }
    if (screen==='help') this.closeControlsGuide=mountControlsGuide(this.panel)
    if (screen==='victory' || screen==='failure') {
      const victory=screen==='victory'
      if (victory && state.extraOffered) {
        const dark=state.extraOffered==='dark-flare'
        this.panel.innerHTML=`<div class="result-heading"><p class="eyebrow">緊急報告 · エクストラクエスト ★4</p>
          <h2>${dark?'闇堕ちフレア出現':'歴戦のレボテンシ出現'}</h2><p class="result-record">${state.guildResult??''}</p></div>
          <p>${dark?'街中の川':'夕凪の石浜'}に出撃。体力・スタミナ・回復薬は全快。<br>出現1回につき挑戦は一度。${dark?'見送った場合や敗北後は「魔の手が迫る」を再クリアして出現を待とう。':'敗北や途中離脱後は、MR1緊急クエストをクリアして再出現を待とう。'}</p>
          <div class="menu-actions compact-actions">${button('extra-accept','今すぐ挑戦',true)}${button('extra-decline','見送る')}</div>
          ${ranked?'<div id="ranking-result"></div>':''}`
        if(ranked) void this.showRankingResult(select('ranking-result'),run,result)
        return
      }
      const difference=clear?.previousBest===undefined?undefined:clear.time-clear.previousBest
      const record=difference===undefined?'初クリア':difference===0?'自己ベストと同タイム':
        difference<0?`自己ベスト更新 · −${rankingTime(-difference)}`:`自己ベストとの差 +${rankingTime(difference)}`
      this.panel.innerHTML=`
        <div class="result-heading"><h2>${victory?'討伐成功':'討伐失敗'}</h2>
        <p class="result-target">${selected.name} · ${hunterLabels[hunter]}</p></div>
        ${event && !clear?(victory && reward?`<div class="result-summary"><p class="result-record">クリア報酬 · ${reward.name}</p><p class="result-record">出撃前のキャラクター選択で装備できる。</p></div>`:''):
        `<div class="result-summary"><p class="result-time" aria-label="${victory?'討伐タイム':'経過時間'}">${victory && clear?rankingTime(clear.time):clock(battle?.elapsed??0)}</p>
        ${victory && clear?`<p class="result-record">${record}</p>`:''}</div>`}
        ${victory && state.guildResult?`<p class="result-record">${state.guildResult}</p>` :''}
        ${extra && !victory?`<p class="result-record">${extra==='dark-flare'?'闇堕ちフレアは去った。「魔の手が迫る」を再クリアして出現を待とう。':'歴戦のレボテンシは去った。MR1緊急クエストをクリアして再出現を待とう。'}</p>`:''}
        ${victory && !extra && state.guildQuest?.report?`<p class="result-record">${state.guildQuest.report}</p>`:''}
        <div class="menu-actions compact-actions">${extra?'':button('retry','再戦',true)}${state.guildQuest?button('guild','集会場へ'):onslaught?button('onslaught','絶望襲来へ'):button('quest-menu','選択へ')}${victory&&ranked?button('boss-rankings','ランキング'):''}${button('title','タイトルへ')}</div>
        ${victory&&ranked?'<div id="ranking-result"></div>':''}`
    }
    if (screen==='victory' && ranked) void this.showRankingResult(select('ranking-result'),run,result)
    if (screen==='error') {
      this.panel.innerHTML=`<div class="eyebrow">読み込みエラー</div><h2>狩場を開けない</h2><p id="error-detail"></p><div class="menu-actions">${button('refresh','再読み込み',true)}</div>`
      select('error-detail').textContent=error??'読み込みに失敗した。'
    }
    this.panel.scrollTop=0
  }

  private paginate(placeControls:(controls:HTMLDivElement)=>void,total:number,size:number,page:number,render:(start:number,end:number,page:number)=>void) {
    const pages=Math.ceil(total/size)
    if(pages<=1) {
      render(0,total,0)
      return
    }
    const controls=document.createElement('div')
    controls.className='page-controls'
    controls.innerHTML='<button class="secondary" type="button">前へ</button><span aria-live="polite"></span><button class="secondary" type="button">次へ</button>'
    placeControls(controls)
    const [previous,next]=controls.querySelectorAll('button')
    const indicator=controls.querySelector('span')!
    const update=(requested:number)=>{
      page=clamp(requested,0,pages-1)
      render(page*size,Math.min((page+1)*size,total),page)
      indicator.textContent=`${page+1} / ${pages}`
      previous.disabled=page===0
      next.disabled=page===pages-1
    }
    previous.addEventListener('click',()=>update(page-1))
    next.addEventListener('click',()=>update(page+1))
    update(page)
  }

  private async showPlayerCounts(labels:Iterable<HTMLElement>, request:ReturnType<typeof monsterPlayerCounts>) {
    const entries=Array.from(labels,label=>({label,boss:label.dataset.playerCount!}))
    for(const {label} of entries) label.textContent='集計中…'
    const counts=await request.catch(()=>undefined)
    for(const {label,boss} of entries) {
      if (!label.isConnected || label.dataset.playerCount!==boss) continue
      label.textContent=counts ? `挑戦者 ${playerCountFormat.format(counts.get(boss)??0)}人` : '挑戦者数 未取得'
    }
  }
  private async refreshRankings(selected:string, hunter:HunterId, list:HTMLElement, footer:Element) {
    footer.querySelector('.page-controls')?.remove()
    const loading=document.createElement('p')
    loading.textContent='ランキングを読み込み中…'
    list.replaceChildren(loading)
    try {
      const scores=await listScores(selected,hunter)
      if(!loading.isConnected) return
      if(!scores.length) {
        loading.textContent='この部門の討伐記録はまだない。'
        return
      }
      const table=document.createElement('table')
      table.className='ranking-table'
      table.innerHTML='<thead><tr><th scope="col">順位</th><th scope="col">プレイヤー</th><th scope="col">討伐タイム</th></tr></thead>'
      list.replaceChildren(table)
      const body=table.createTBody()
      this.paginate(controls=>footer.append(controls),scores.length,4,0,(start,end)=>{
        body.replaceChildren()
        for(let index=start;index<end;index++) {
          const score=scores[index]
          const row=body.insertRow()
          row.insertCell().textContent=String(index+1)
          const nickname=row.insertCell()
          nickname.textContent=score.nickname
          nickname.title=score.nickname
          row.insertCell().textContent=rankingTime(score.time_ms)
        }
      })
    } catch {
      if(!loading.isConnected) return
      loading.textContent='ランキングに接続できなかった。'
      const retry=document.createElement('button')
      retry.type='button'; retry.className='secondary'; retry.textContent='再読み込み'
      retry.addEventListener('click',()=>void this.refreshRankings(selected,hunter,list,footer))
      list.append(retry)
    }
  }
  private async showRankingResult(container:HTMLElement,run?:RankingRun,result?:Promise<number|null>) {
    container.innerHTML='<details class="menu-disclosure"><summary>ランキング記録の登録</summary><p class="ranking-note" role="status">登録できる記録を確認中…</p></details>'
    const details=container.querySelector('details')!
    const status=container.querySelector('p')!
    const time=await result
    if(!container.isConnected) return
    if(!run || time==null) {
      status.textContent='今回は世界ランキングに登録できない。'
      return
    }
    const label=`${hunterLabels[run.hunter]}の世界ランキング用タイム ${rankingTime(time)}`
    status.textContent=label
    const form=document.createElement('form')
    form.className='ranking-entry'
    form.innerHTML=`<label for="ranking-nickname">公開ニックネーム</label>
      <input id="ranking-nickname" class="ranking-field" type="text" required autocomplete="nickname" maxlength="32">
      <button class="secondary" type="submit">記録を登録</button>`
    const input=form.querySelector('input')!
    const submit=form.querySelector('button')!
    try { input.value=localStorage.getItem('shiosai-ranking-nickname')??'' } catch { /* Optional preference. */ }
    form.addEventListener('submit',async event=>{
      event.preventDefault()
      if(submit.disabled) return
      const nickname=input.value.trim()
      if(!nickname || [...nickname].length>16 || /[<>\u0000-\u001f\u007f]/.test(nickname)) {
        status.textContent='ニックネームは1〜16文字で入力して。記号の < と > は使えない。'
        return
      }
      submit.disabled=true; input.disabled=true
      status.textContent='記録を登録中…'
      try {
        const saved=await saveScore(run,nickname)
        try { localStorage.setItem('shiosai-ranking-nickname',nickname) } catch { /* Optional preference. */ }
        form.remove()
        status.textContent=saved.personal_best?`自己ベストを登録した · ${rankingTime(saved.time_ms)}`:
          `${label} · 登録済みの自己ベスト ${rankingTime(saved.time_ms)}`
      } catch {
        input.disabled=false; submit.disabled=false
        status.textContent='記録を登録できなかった。もう一度試して。'
      }
    })
    details.append(form)
  }
  status(b: Battle, lock: boolean) {
    if (this.current && this.current!=='paused' && this.current!=='layout' && this.current!=='movie') return
    this.gauge(this.hp,b.hp,b.weapon.hp)
    this.gauge(this.stamina,Math.floor(b.stamina),b.weapon.stamina)
    const drinking=this.current!=='layout' && b.drinking
    const potionLabel=drinking?'服用中':'回復薬'
    this.write(this.potionLabel,potionLabel)
    this.write(this.potionCount,`残り${b.remainingPotions}`)
    this.potionButton.classList.toggle('drinking',drinking)
    this.potionButton.setAttribute('aria-label',`${potionLabel} 残り${b.remainingPotions}回`)
    this.potionButton.setAttribute('aria-disabled',String(this.current!=='layout' && !b.canDrinkPotion))
    const primary=b.primaryBossHealth
    this.write(this.bossName,primary.name)
    if(b.flare) {
      const energy=Math.floor(b.flare.energy)
      const spell=b.flare.available
      this.gauge(this.energy,energy,maxEnergy)
      this.write(this.energyValue,`${energy} / ${maxEnergy}`)
      this.write(this.specialButton,spell?.name??'フレア')
      this.specialButton.setAttribute('aria-disabled',String(!spell))
    } else if(b.tachi && this.current!=='layout'){
      const ki=b.tachi.ki
      this.gauge(this.energy,ki,100);this.write(this.energyValue,`剣気 ${ki} / 100`)
      this.specialButton.classList.toggle('tachi-ready',ki>=60)
      this.flareStatus.classList.toggle('tachi-charged',ki>=60)
      this.specialButton.setAttribute('aria-disabled',String(ki<60 || !!b.outcome))
    } else if(b.naganotama && this.current!=='layout') {
      const left=b.tamaFieldSeconds
      const next=b.tamaFieldCooldown
      const fatigue=b.tamaFatigue
      const hold=b.tamaFieldCharge
      this.gauge(this.energy,left?left:hold?hold*5:b.chargeValue*5,5)
      this.write(this.energyValue,fatigue?`行動不可 · ${fatigue.toFixed(1)}秒`:
        left?`${b.tamaFieldFollowing?'追従':'固定'} · 爆発まで ${left.toFixed(1)}秒`:
        hold?'劇毒を溜めている':b.chargeValue?`眼鏡光線 ${Math.round(b.chargeValue*100)}%`:next?`劇毒の再使用まで ${next.toFixed(1)}秒`:'劇毒 使用可能')
    } else if(b.sniper && this.current!=='layout') {
      const ratio=b.sniperCharge
      const distance=b.sniperDistance
      const scale=sniperDistanceScale(distance)
      const range=scale>=1?'適正距離':'威力 '+Math.round(scale*100)+'%'
      const reloading=b.sniperReloading
      const empty=b.sniperNeedsReload
      const wait=b.sniperReload
      const accuracy=ratio>=1?'必中':'命中 '+Math.floor(sniperShot(ratio).chance*100)+'%'
      const settling=wait>0?` · 次弾まで ${wait.toFixed(1)}秒`:''
      this.gauge(this.energy,reloading?b.sniperReloadProgress:ratio,1)
      this.write(this.energyValue,reloading?`装填中 · 行動不可${settling}`:
        empty?`弾切れ · タップで装填${settling}`:
        b.playerState==='charge'||ratio>0?`${b.playerState==='charge'?'溜め':'保持'} ${Math.round(ratio*100)}% · ${accuracy} · ${range}`:
        wait?`装填済み${settling} · ${range}`:`${distance.toFixed(1)}m · ${range}`)
      const label=reloading?'loading':empty?'empty':'shot'
      if(this.specialButton.dataset.sniperLabel!==label || !this.specialButton.firstElementChild) {
        this.specialButton.dataset.sniperLabel=label
        this.specialButton.innerHTML=reloading?'<span>装填中</span><small>行動不可</small>':
          empty?'<span>装填</span><small>タップ</small>':'<span>見極め<br>ショット</span><small>長押し</small>'
      }
      this.specialButton.setAttribute('aria-disabled',String(reloading || !empty && wait>0 || !!b.outcome))
      this.specialButton.setAttribute('aria-label',reloading?'装填中、行動不可':empty?'見極めショット、タップで装填':`見極めショット。適正距離 ${sniperConfig.idealMin}〜${sniperConfig.idealMax}m`)
    } else if(b.reaper && this.current!=='layout') {
      const reaper=b.reaper
      const ratio=b.hp/b.weapon.hp
      const power=Math.round((lowHealthPower(ratio)-1)*100)
      const mark=b.activeReaperMark
      const markCooldown=Math.ceil(reaper.markReadyAt-b.elapsed)
      const markLabel=mark ? `回収 ${mark.stacks}/${maxMarkStacks} · ${Math.ceil(mark.expires-b.elapsed)}秒`
        : markCooldown>0 ? `あと${markCooldown}秒` : ratio<=markCost ? 'HP不足' : 'HP 7%消費'
      this.write(this.markStatus,markLabel)
      this.markButton.classList.toggle('mark-active',!!mark)
      this.markButton.classList.toggle('mark-full',mark?.stacks===maxMarkStacks)
      this.markButton.setAttribute('aria-label',`断命の刻印、${markLabel}${mark ? '、' + mark.target.data.name : ''}`)
      this.markButton.setAttribute('aria-disabled',String(!!b.outcome || b.drinking || (!mark && (markCooldown>0 || ratio<=markCost))))
      const blood=reaper.bloodActive(b.elapsed)
      const ready=reaper.ready
      this.hp.classList.toggle('reaper-danger',ratio<=.25)
      this.gauge(this.energy,reaper.soul,maxSoul)
      this.write(this.energyValue,`魂 ${reaper.soul}%${power?'　攻撃 +'+power+'%':''}`)
      const label=ready?'長押し 死線断ち':blood?`残り${Math.ceil(reaper.bloodUntil-b.elapsed)}秒`:ratio<=bloodCost?'HP不足':'HP 10%消費'
      this.specialButton.querySelector('small')!.textContent=label
      this.specialButton.classList.toggle('soul-full',ready)
      this.specialButton.classList.toggle('blood-active',blood)
      this.specialButton.style.setProperty('--soul',`${reaper.soul}%`)
      this.specialButton.setAttribute('aria-label',`血装、${label}。魂 ${reaper.soul}%`)
    }
    if(this.current!=='layout') {
      const cooldown=Math.ceil(b.skillCooldown)
      const bomb=b.prankster?.mark
      const perfect=(b.prankster?.perfectUntil??0)>b.elapsed
      const mimic=b.mimic
      const next=mimic?megane[mimic.nextColor]:undefined
      const mimicLabel=mimic && next? cooldown?cooldown+'秒':`${next.label} · 残${mimic.remainingInVolley(b.elapsed)}`:''
      if(mimic && next) {
        this.gauge(this.energy,mimic.points,mimicMaxPoints)
        this.write(this.energyValue,`召喚 ${mimic.points}/${mimicMaxPoints} · 次 ${next.label}`)
      }
      this.skillButton.classList.toggle('firecracker-armed',!!bomb)
      this.skillButton.classList.toggle('firecracker-ready',!!mimic?.canSummon(b.elapsed) || perfect && !bomb)
      this.write(this.skillTimer,b.naganotama?b.tamaFieldSeconds?`${b.tamaFieldSeconds.toFixed(1)}秒`:b.tamaFieldCooldown?`${Math.ceil(b.tamaFieldCooldown)}秒`:'長押し':b.mimic?mimicLabel:bomb? `${bomb.quickCharge?'強化':'設置中'} ${Math.ceil(bomb.expires-b.elapsed)}秒` :
        cooldown?cooldown+'秒':perfect?'強化':'')
      this.skillButton.setAttribute('aria-disabled',String(!!bomb || cooldown>0 || !!b.outcome ||
        b.naganotama && !b.tamaFieldFollowing && (!!b.tamaFieldCooldown || !!b.tamaFatigue) ||
        !!mimic && !mimic.canSummon(b.elapsed)))
      if(b.mimic && this.skillButton.dataset.technique!==mimicLabel) {
        this.skillButton.dataset.technique=mimicLabel
        this.skillButton.setAttribute('aria-label',`メガネ様、${next?.effect??''}、${mimicLabel}`)
      }
    }
    this.gauge(this.bossHp,primary.hp,primary.max)
    const attention=b.attentionLevel
    this.attention.hidden=attention===undefined || this.current==='layout'
    if(attention!==undefined) {
      this.gauge(this.attentionFill,attention,100)
      this.write(this.attentionValue,`${attention}%`)
      this.attention.dataset.level=attention===100?'full':attention>=80?'high':attention>=50?'raised':'low'
    }
    const mudPower=b.bossResource
    this.mudPower.hidden=mudPower===undefined || this.current==='layout'
    if(mudPower!==undefined) {
      const value=Math.floor(mudPower)
      this.gauge(this.mudFill,value,100)
      this.write(this.mudValue,`${value}%`)
      this.mudPower.classList.toggle('danger',value>=80)
    }
    const mudTime=Math.ceil(b.mudSeconds)
    this.mudDirty.hidden=mudTime===0 || this.current==='layout'
    if(mudTime) this.write(this.mudTime,`泥汚れ ${mudTime}秒`)
    const ghost=b instanceof MascuteBattle?b:undefined
    this.ghostHud.hidden=!ghost||this.current==='layout'
    if(ghost&&!this.ghostHud.hidden){
      this.ghostIcons.forEach((icon,i)=>{
        const on=i<ghost.armor
        if(!on&&icon.classList.contains('lit'))icon.classList.add('broken')
        if(on)icon.classList.remove('broken')
        icon.classList.toggle('lit',on)
      })
      royalIds.forEach((key,i)=>{
        const left=multiples[key]-ghost.hits%multiples[key],el=this.ghostCounts[i]
        const value=el.lastElementChild!,label=String(left)
        if(value.textContent!==label)value.textContent=label
        el.classList.toggle('next',left===1);el.classList.toggle('queued',ghost.reserved===key)
      })
      const note=ghost.fistWindow?`霊王の拳 ${ghost.fistRemaining.toFixed(1)}秒　${ghost.interruptDamage}/151　防御・回避不可`:
        ghost.active?.id==='break'?'必殺技阻止':ghost.reserved?'予約 '+ghostMoves[ghost.reserved].name:''
      this.write(this.ghostNote,note);this.ghostProgress.hidden=!ghost.fistWindow
      if(ghost.fistWindow)this.gauge(this.ghostProgress,ghost.interruptDamage,151)
    }
    const makua=b instanceof MakuaBattle?b:undefined
    this.makuaHud.hidden=!makua||this.current==='layout'
    this.hud.classList.toggle('makua-hud-active',!this.makuaHud.hidden)
    if(makua && !this.makuaHud.hidden){
      this.gauge(this.makuaPride,makua.pride,100)
      this.write(this.makuaForm,makua.formName)
      this.write(this.makuaValue,Math.floor(makua.pride)+'%')
      this.makuaHud.dataset.form=makua.form
    }
    const curse=this.curseHud
    const curseStatus=b instanceof UtsumaniaBattle?b:b instanceof EmperorShoreTrioBattle?b.curseStatus:undefined
    curse.hidden=!curseStatus || this.current==='layout'
    this.hud.classList.toggle('curse-hud-active',!curse.hidden)
    if(curseStatus && !curse.hidden){
      const {pollution,stacks,illness}=curseStatus
      this.gauge(this.curseFill,pollution,100)
      this.write(this.curseMarks,'📖 '+'●'.repeat(stacks)+'○'.repeat(3-stacks))
      this.write(this.curseState,illness?'☁ 鬱 '+Math.ceil(illness)+'秒':stacks===2?'次で必殺':'精神汚染')
      curse.classList.toggle('danger',stacks>=2)
    }
    const second=b.secondaryBossHealth
    this.secondBoss.hidden=!second
    this.hud.classList.toggle('duo-hud',!!second)
    if(second) {
      this.write(this.secondBossName,second.name)
      this.gauge(this.secondBossHp,second.hp,second.max)
    }
    const third=b.tertiaryBossHealth
    this.thirdBoss.hidden=!third
    this.hud.classList.toggle('trio-hud',!!third)
    if(third) {
      this.write(this.thirdBossName,third.name)
      this.gauge(this.thirdBossHp,third.hp,third.max)
    }
    const bindingTime=this.current==='layout'?0:Math.ceil(b.dodgeLockSeconds)
    const tamaStep=b.naganotama && b.tamaFieldFollowing
    this.write(this.dodgeButton,bindingTime?`封じ ${bindingTime}秒`:tamaStep?b.tamaCanStep?'毒噴き':'使用済':'回避')
    this.dodgeButton.setAttribute('aria-disabled',String(bindingTime>0 || !!b.tamaFatigue || tamaStep && !b.tamaCanStep))
    this.dodgeButton.setAttribute('aria-label',tamaStep?'毒噴きステップ':'回避')
    const binding=bindingTime?`波動拘束 ${bindingTime}秒`:''
    const broken=this.current!=='layout' && b.guardBroken
    const notice=b.callout || (lock?'ロックオン中':'')
    const reverse=b.reverseMovement>0 ? `移動反転 ${Math.ceil(b.reverseMovement)}秒` : ''
    this.write(this.callout,[broken?'ガード崩れ':'',binding,reverse,b.statusNotice,notice].filter(Boolean).join(' · '))
    this.callout.classList.toggle('warning',b.bossState==='windup'||b.bossState==='rage'||b.reverseMovement>0||bindingTime>0||broken)
    this.rage.hidden=!b.rage
    this.write(this.rage,b.rageLabel)
    this.charge.hidden=b.chargeValue===0
    this.charge.style.setProperty('--value',String(b.chargeValue))
    this.charge.classList.toggle('full',b.chargeValue===1)
    this.banner.hidden=this.current==='layout' || b.elapsed>2.1 || b.outcome!==null
    this.write(this.banner,'クエスト開始')
  }
  private gauge(el: HTMLElement,value: number,max: number) {
    const formatted=`${value}/${max}`
    if(this.cache.get(el)===formatted) return
    this.cache.set(el,formatted)
    el.style.setProperty('--value',String(clamp(value/max,0,1)))
    el.setAttribute('aria-valuemin','0'); el.setAttribute('aria-valuemax',String(max)); el.setAttribute('aria-valuenow',String(value))
  }
  private write(el: HTMLElement,text: string) {
    if(el.textContent!==text) el.textContent=text
  }
}
