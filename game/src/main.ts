import { prepareAppearance, clearAppearanceWarm } from './skins/loadout'
import { equippedId, equipId } from './hunter-skins'
import type { SkinAppearance } from './skins/appearance'
import { prepareHunter, warmHunterModule } from './hunters/registry'
import { voiceCues as curseVoices } from './utsumania/voices'
import { encounterFactory } from './encounters/registry'
import { rotatedViewport } from './landscape-viewport'
import { warmQuestModels } from './battle-assets'
import { investigationSequentialMember, sequentialMembers } from './sequential-hunts'
import { effectQuality, isQuality, renderQuality } from './quality'
import { releaseRenderTrees } from './release-render-tree'
import { FrameMeter } from './frame-meter'
import { PremierePlayer, premiereForBoss, publicPremieres } from './movies/premiere'
import { pouVoice, pouVoiceCues } from './dos-pou/voice'
import { galdhandVoice, galdhandVoiceCues } from './galdhand/voice'
import { huntMovies } from './movies/catalog'
import { loadMovie, type MovieReplay } from './movies/replay'
import { createDarkFlareSummons, darkFlare, isDarkFlare, rollDarkFlareExtra } from './dark-flare/config'
import { isDosPou } from './dos-pou/config'
import { mr4ShoreTrio } from './emperor-mr4/config'
import { mr4Momimomi } from './momimomi/config'
import { momimomiVoiceCues } from './momimomi/voice'
import { mr4HeianDuo } from './emperor-mr4/heian-duo-config'
import { mr4TemplePaper } from './emperor-mr4/temple-paper-config'
import { mr4ShoreDuo } from './emperor-mr4/shore-duo-config'
import { mr4Dokudoku } from './dokudoku/config'
import { kokkoVoiceCues } from './dokudoku/voice'
import { ghostCues } from './mascute/sounds'
import { mr4Mascute } from './mascute/config'
import { mascuteVoiceCues, mascuteVoices } from './mascute/voice'
import { mr4Makua } from './makua/config'
import { makuaVoice } from './makua/voice'
import { utsumania, isUtsumania } from './utsumania/config'
import { wraithVoices, isWraith } from './wraith/config'
import { isGaldhand } from './galdhand/config'
import { kabamagia } from './kabamagia/config'
import { ganmel, ganmelVoices } from './ganmel/config'
import ganmelIntroTimeline from './ganmel/intro-timeline.json'
import { ACESFilmicToneMapping, PCFShadowMap, Scene, SRGBColorSpace, WebGLRenderer } from 'three'
import { Battle, battleStep } from './battle'
import { BattleAudio, battleTrack, fullMonsterVoices } from './battle-audio'
import { HuntCamera } from './camera'
import { ContactShadow } from './contact'
import { ControlLayout } from './control-layout'
import { Joystick } from './joystick'
import { JoystickEditor } from './joystick-editor'
import { JoystickPreferences } from './joystick-settings'
import { greatsword, tidebeast, type MonsterData } from './config'
import { Effects } from './effects'
import { summitTrio } from './summit-trio/config'
import { paperAndRaven } from './duo/config'
import { fieldFor, type FieldId } from './fields'
import { earthGanmelTrio, onslaughtQuests, onslaughtUnlocked, quests, veteranQuest } from './quests'
import { isTarunruVariant } from './starfell/config'
import { emperor, emperorMoves } from './emperor/config'
import { FlareModel } from './flare/model'
import { loadMeganesama } from './mimic/meganesama'
import { ReaperModel } from './reaper/model'
import { HunterModel } from './hunter'
import { hunterUnlockHint, isHunterId } from './hunter-selection'
import { clearEvent, darkFlareWon, hunterSkins, savedSkin, saveSkin, skinUnlocked } from './hunter-skins'
import { Controls } from './input'
import { MonsterModel } from './monster-model'
import { rankedHunters, beginRun, finishRun, offlineHunt, type HunterId, type RankingRun } from './rankings'
import { bestClearTime, recordClearTime } from './clear-times'
import { maxTargetSlots, TargetControls } from './target-controls'
import { hasEnteredFirstQuest, rememberFirstQuest } from './first-quest-controls'
import { clearGuildQuest, guildQuestAvailable, guildStories, readGuildProgress, storyProgress, type GuildQuest, type GuildStory } from './guild'
import { Interface, type ClearResult, type Command, type Quality, type Screen } from './ui'
import { Arena } from './world'
import { sabottenanbon } from './sabottenanbon/config'
import effectData from './sabottenanbon/effects.json'
import { BreathBloom } from './sabottenanbon/bloom'
import { acceptExtraQuest, extraQuestWon, rewardExtraQuest, rollExtraQuest } from './revotenshi/extra-quest'
import { revotenshi, revotenshiVoices, veteran } from './revotenshi/config'
import { kouper, kouperVoices } from './kouper/config'
import { kogobon } from './kogobon/config'
import { kogobonEmperor, kogobonVoices } from './kogobon/emperor-config'
import { noIntroCues, type MonsterIntro } from './monster-intro'
import { IntroSoundtrack } from './intro-soundtrack'
import { raven, mr4RavenEmperor, isRavenEmperor } from './raven/config'
import { ravenVoices } from './raven/voice'
import { kouencho, kouenchoVoices, mr4Enen } from './kouencho/config'
import { checkForAppUpdate } from './app-update'
import './style.css'
import './ranking-screen.css'

const game=document.querySelector<HTMLElement>('#game')!
const frameMeter=new URLSearchParams(location.search).has('perf') ? new FrameMeter(game) : undefined
const canvas=document.querySelector<HTMLCanvasElement>('#view')!
const introOverlay=document.querySelector<HTMLElement>('#monster-intro')!
const introName=document.querySelector<HTMLElement>('#monster-intro-name')!
const introSkip=document.querySelector<HTMLButtonElement>('#monster-intro-skip')!
const introPlaySound=document.querySelector<HTMLButtonElement>('#monster-intro-play-sound')!
const introTracks: Readonly<Record<string,string>> = {
  [kouencho.id]:'kouencho.mp3',
  [ganmel.id]:'ganmel.mp3',
  [kogobon.id]:'kogobon.mp3',
  [sabottenanbon.id]:'sabottenanbon.mp3',
}
const premierePlayer=new PremierePlayer(document.querySelector('#premiere')!,document.querySelector('#premiere-video')!,
  document.querySelector('#premiere-close')!,
  document.querySelector('#premiere-play')!,document.querySelector('#premiere-status')!)
const joystickPreferences=new JoystickPreferences()
const joystick=new Joystick(document.querySelector('#touch')!,document.querySelector('#stick-zone')!,
  document.querySelector('#stick')!,()=>input.enabled)
const input:Controls=new Controls(canvas,joystick)
const audio=new BattleAudio()
let quality: Quality=input.coarse?'low':'high'
try {
  const preference=localStorage.getItem('shiosai-quality')
  if (isQuality(preference)) quality=preference
} catch { /* Storage may be disabled. */ }

const investigationRoute = new URLSearchParams(location.search).has('investigation')
let investigation: Awaited<ReturnType<typeof import('./investigation/ui/mode').investigationMode>> | undefined
let screen: Screen | null='loading'
let helpFrom: Screen='title'
let basicControlsFrom: 'hunters' | 'paused'='hunters'
let settingsFrom: 'title' | 'paused'='title'
let rankingFrom: 'title' | 'guild' | 'quest' | 'victory'='title'
let addedQuest:(typeof quests)[number]|undefined
let selectedMonster=tidebeast
type SequentialHunt={
  quest:MonsterData; members:readonly MonsterData[]; index:number; advancing:boolean; investigation:boolean
  configure:(next:Battle)=>void
}
let sequential:SequentialHunt|undefined
const huntQuestId=()=>sequential?.quest.id??battle.questData.id
const relayProgress=document.querySelector<HTMLElement>('#relay-progress')!
function syncRelayProgress(){
  relayProgress.hidden=!sequential
  relayProgress.textContent=sequential?`第${sequential.index+1}/${sequential.members.length}戦`:''
}
function stageInstance(master:string,index:number,investigation=false){
  return `/relay/${investigation?'investigation/':''}${master}/${index}`
}
let guildProgress=readGuildProgress()
let guildRank=guildProgress.rank
let guildStory:GuildStory|undefined
let storyIndex=0
const earthStory=()=>guildStory?.id==='earth-invasion'
let guildQuest:GuildQuest|undefined
let guildResult=''
type ExtraOffer={kind:'veteran';token:string}|{kind:'dark-flare'}
let extraOffer:ExtraOffer|undefined
let extraHunt:ExtraOffer['kind']|undefined
const selectedOnslaught=()=>onslaughtQuests.find(quest=>quest.monster.id===selectedMonster.id)
const onslaughtReady=()=>{
  const quest=selectedOnslaught()
  return !!quest && onslaughtUnlocked(quest,extraQuestWon(),darkFlareWon())
}
let handledEventVictory=false
const selectedEvent=()=>quests.some(quest=>quest.event && quest.monster.id===selectedMonster.id)
let equippedSkin=savedSkin()
let equippedFlareSkin=savedSkin('flare')
let appearance:SkinAppearance|undefined
let changingSkin=false
let skinMessage=''
let selectedHunter:HunterId='greatsword'
let previewHunter:HunterId=selectedHunter
let flareModel:FlareModel|undefined
let reaperModel:ReaperModel|undefined
let huntStarted: number | undefined
let clearResult: ClearResult | undefined
let startCuePending=false
let openingPending: Parameters<BattleAudio['play']>[0] | undefined
const openingVoices: Readonly<Record<string, { cue: Parameters<BattleAudio['play']>[0]; end: number }>> = {
  [kouencho.id]: {cue:kouenchoVoices.intro,end:9.42},
  [ganmel.id]: {cue:ganmelVoices.intro,end:ganmelIntroTimeline.openingEnd},
}
const introLoaders = new Map([
  [ganmel.id, async (): Promise<MonsterIntro> => new (await import('./ganmel/intro')).GanmelIntro()],
  [kouencho.id, async (): Promise<MonsterIntro> => new (await import('./kouencho/intro')).KouenchoIntro()],
  [kogobon.id, async (): Promise<MonsterIntro> => (await import('./kogobon/intro')).KogobonIntro.create()],
  [sabottenanbon.id, async (): Promise<MonsterIntro> => (await import('./sabottenanbon/intro')).SabottenanbonIntro.create()],
])
const introCache = new Map<string,Promise<MonsterIntro | undefined>>()
const encounteredThisSession = new Set<string>()
let activeMovie:MovieReplay|undefined
const movieToggle=document.querySelector<HTMLButtonElement>('#movie-toggle')!
const movieProgress=document.querySelector<HTMLProgressElement>('#movie-progress')!
const movieStick=document.querySelector<HTMLElement>('#stick')!
const movieButtons=document.querySelectorAll<HTMLElement>('#touch [data-action]')
let activeIntro: { shot: MonsterIntro; finish: () => void; soundtrack?: IntroSoundtrack; time: number } | undefined
let renderer: WebGLRenderer
let scene: Scene
let arena: Arena
const fields=new Map<FieldId,Arena>()
let bloom: BreathBloom | undefined
let hunter: HunterModel
const battles=new Map<string,Battle>()
const battleRenderRoots=new WeakMap<Battle,Scene>()
const groupActors=new WeakMap<Battle,Battle[]>()
function rememberBattle(key:string,encounter:Battle,scope:Scene) {
  battles.set(key,encounter)
  battleRenderRoots.set(encounter,scope)
  // A nested scene owns only this encounter's warning and effect meshes, not lights or the arena.
  scope.name='encounter effects'
  scope.visible=false
  scene.add(scope)
}
function unloadBattle(key:string,encounter:Battle) {
  encounter.clearWeather()
  encounter.installHunterBehavior()
  encounter.onEncounterRelease?.()
  const scope=battleRenderRoots.get(encounter)
  const models=[...new Set(encounter.cachedModels)]
  const roots=[...models.map(model=>model.root),...(scope?[scope]:[])]
  for(const model of models)model.dispose(false,false)
  releaseRenderTrees(roots)
  battles.delete(key)
  battleRenderRoots.delete(encounter)
}
function trimHuntCache() {
  if(!battle||!titleBattle)return
  const keep=new Set([battle,titleBattle,...(groupActors.get(battle)??[])])
  const active=new Set([battle,...(groupActors.get(battle)??[])])
  for(const model of battle.cachedModels)model.setMinimumDetail(quality==='minimum')
  for(const entry of battles.values()) {
    const scope=battleRenderRoots.get(entry)
    if(scope) scope.visible=active.has(entry)
  }
  const entries=[...battles.entries()].filter(([,entry])=>!keep.has(entry))
  // Retain only the most recent ordinary encounter while at the title. Once
  // another hunt starts, release the old one. This is not a graphics option.
  const warm= battle===titleBattle ? entries.filter(([key])=>!key.includes('/investigation/')).at(-1)?.[1]:undefined
  let removed=false
  for(const [key,entry] of entries)if(entry!==warm){unloadBattle(key,entry);removed=true}
  const used=new Set([arena,battle.field,titleBattle.field,...[...battles.values()].map(entry=>entry.field)])
  for(const [id,field] of fields)if(!used.has(field)){field.dispose();fields.delete(id);removed=true}
  if(removed)renderer?.renderLists.dispose()
}
let camera: HuntCamera
let fx: Effects
let battle: Battle
input.captureReaper=button=>battle?.reaperIntent(button)
let titleBattle: Battle
let rankingRequest: Promise<RankingRun | undefined> | undefined
let rankingRun: RankingRun | undefined
let rankingResult: Promise<number|null> | undefined
let hunterShadow: ContactShadow, bossShadow: ContactShadow
let partnerShadows:ContactShadow[]
let dirty=true, lastShadowUpdate=-Infinity
function updateShadows(now:number, force=false) {
  const hz=renderQuality[quality].shadowHz
  if (hz && (force || now-lastShadowUpdate>=1000/hz-.5)) {
    renderer.shadowMap.needsUpdate=true
    lastShadowUpdate=now
  }
}
let latest=performance.now(), titleTime=0, accumulator=0, uiTimer=0
const step=battleStep
const ui=new Interface(tidebeast,input.coarse,command,applyQuality,audio,chooseHunter,chooseSkin,chooseGuildQuest,chooseGuildRank,chooseGuildStory,chooseSpecialQuest,watchMovie)
ui.show(screen,quality)
const swordTest=import.meta.env.MODE==='sword-test' || import.meta.env.MODE==='combo-trial'
const swordOpponents=[tidebeast,mr4Makua,mr4Mascute,raven,mr4RavenEmperor,mr4Enen,utsumania,mr4Dokudoku,mr4Momimomi]
const testOpponent=(swordTest || import.meta.env.DEV) && swordOpponents.find(m=>m.id===new URLSearchParams(location.search).get('opponent'))
const privateTrial=import.meta.env.VITE_MIMIC_TRIAL==='1'
const sniperTrial=import.meta.env.VITE_SNIPER_TRIAL==='1'
const testMode=import.meta.env.DEV && new URLSearchParams(location.search).has('test')
const testFirstQuestControls=testMode && new URLSearchParams(location.search).has('first-quest-controls')
const flarePrototype=import.meta.env.MODE==='flare-prototype'
const templeTrial=(testMode || flarePrototype) && new URLSearchParams(location.search).get('field')==='temple'
const controlsLayout=new ControlLayout(() => switchTo('control-menu'),joystickPreferences,joystick)
const joystickEditor=new JoystickEditor(joystickPreferences,controlsLayout,()=>switchTo('control-menu'))
const targeting=new TargetControls(model => {
  if (screen!==null) return
  battle.selectLockTarget(model,true)
}, () => controlsLayout.refresh())
controlsLayout.setLandscape(input.coarse)
resize()
window.addEventListener('resize',resize)
window.visualViewport?.addEventListener('resize',resize)
const resetForRotation=()=>{ battle?.flare?.cancelCombo();input.clear(); joystickEditor.resetInput() }
rotatedViewport.addEventListener('change',()=>{
  resetForRotation()
  controlsLayout.setLandscape(input.coarse)
  frameMeter?.reset()
  resize()
})
window.screen.orientation?.addEventListener('change',resetForRotation)
window.addEventListener('orientationchange',resetForRotation)
window.addEventListener('blur',()=>joystickEditor.resetInput())
window.addEventListener('pagehide',()=>joystickEditor.resetInput())
document.addEventListener('visibilitychange',()=>{ if(document.hidden) joystickEditor.resetInput() })

const atTitle=()=>screen==='title'
const isLoading=()=>screen==='loading'

function mountSniperTrial() {
  const choices=[ganmel,raven,mr4Enen,mr4Momimomi,earthGanmelTrio]
  const select=document.createElement('select')
  select.setAttribute('aria-label','スナイパー試遊クエスト')
  for(const data of choices) {
    const label=data===earthGanmelTrio?'ガンベル3体（憎いハンマー達）':data.name
    select.add(new Option(label,data.id))
  }
  select.value=choices.find(data=>data.id===new URLSearchParams(location.search).get('hunt'))?.id??ganmel.id
  const play=document.createElement('button')
  play.id='trial-start'; play.className='primary'; play.textContent='スナイパーで試遊'
  play.onclick=()=>{
    audio.unlock()
    guildQuest=undefined;extraHunt=undefined;extraOffer=undefined
    selectedMonster=choices.find(data=>data.id===select.value)??ganmel
    selectedHunter='sniper';ui.selectMonster(selectedMonster);switchTo('paused');void startHunt('retry')
  }
  document.querySelector('#panel')!.prepend(select,play)
}
function switchTo(next: Screen | null, keepCue?: Parameters<BattleAudio['play']>[0]) {
  investigation?.pause(next!==null)
  frameMeter?.reset()
  if(next===null || next==='movie') audio.resume()
  else {
    audio.pauseMusic()
    const keepVoice=next==='paused'||next==='settings'||next==='layout'||next==='joystick'||next==='control-menu'
    audio.stopEffects(keepCue,...(keepVoice||next==='victory'||next==='failure'?fullMonsterVoices:[]))
  }
  if(next!=='hunters' && next!=='basic-controls' && next!=='loading'){
    warmQuestModels([])
    if(next!=='intro')clearAppearanceWarm()
  }
  if((screen==='skins'||screen==='hunters')&&next!=='skins'&&next!=='hunters')hunter?.releaseInactiveCostumes()
  if(next==='title' || next==='failure' || next==='victory')warmQuestModels([],'relay')
  if(next==='title' || next==='hunters' || next==='movie'){appearance?.dispose();appearance=undefined}
  if(next==='hunters' || next==='guild' && guildQuest) {
    const id=(guildQuest?.hunt.monster??selectedMonster).id
    const firstVisit=!testOpponent && !encounteredThisSession.has(id)
    premierePlayer.prepare(firstVisit && quality!=='minimum'?premiereForBoss(id):undefined)
    if(firstVisit && !premiereForBoss(id) && next==='hunters')void loadMonsterIntro(id)
  } else if(next!=='basic-controls' && next!=='loading' && next!=='intro') premierePlayer.prepare()
  if(next===null && sequential){
    const upcoming=sequential.members[sequential.index+1]
    warmQuestModels(upcoming?.model?[upcoming.model]:[],'relay')
    if(upcoming)void encounterFactory(upcoming)?.catch(error=>console.warn('Relay preload',upcoming.id,error))
  }
  screen=next
  battle?.flare?.cancelCombo()
  input.flareInput=battle?.flare?action=>battle.captureFlareInput(action,input.held('attack')):undefined
  battle?.mimic?.forget(); input.mimicMode=!!battle?.mimic
  input.clear(); input.greatswordMode=!!battle?.isGreatsword; input.pranksterMode=!!battle?.prankster; input.sniperMode=!!battle?.sniper; input.tamaMode=!!battle?.naganotama; input.reaperMode=!!battle?.reaper; input.tachiMode=!!battle?.tachi; input.enabled=next===null
  accumulator=0
  dirty=true
  targeting.clear()
  if(battle) battle.setSceneModelsVisible(next!=='investigation' && next!=='quest-menu' && next!=='events' && next!=='onslaughts' && next!=='stories' && next!=='guild' && next!=='skins' && next!=='hunters' && next!=='quest' && next!=='quest-guide' && next!=='basic-controls' && next!=='boss-rankings' && next!=='rankings')
  joystickEditor.close()
  const titleRanking=next==='rankings'&&rankingFrom==='title'
  const shownHunter=titleRanking?'greatsword':selectedHunter
  ui.show(next,quality,battle,undefined,rankingRun,rankingResult,shownHunter,clearResult,{addedQuest,investigation:!!investigation,equippedSkin:equippedId(next==='hunters'?previewHunter:'greatsword'),changingSkin,skinMessage,guildProgress,guildRank,guildStory,guildQuest,storyIndex,previewHunter,guildResult,guideHunter:next==='help'?(helpFrom==='hunters'?previewHunter:helpFrom==='paused'?selectedHunter:undefined):undefined,extraOffered:extraOffer?.kind,extraHunt,extraWon:extraQuestWon(),basicControlsBeforeDeparture:basicControlsFrom==='hunters'})
  if(next==='investigation') investigation?.render(document.querySelector('#panel')!,()=>{
    selectedMonster=investigation!.monsters()[0]
    ui.selectMonster(selectedMonster)
    openHunterSelection()
  })
  if(next==='title' && privateTrial) {
    const targets=[ganmel,kouencho,mr4Enen,mr4Momimomi,earthGanmelTrio,raven,kabamagia,utsumania,mr4Mascute]
    const options=document.createElement('select')
    options.className='ranking-field';options.setAttribute('aria-label','ミミック試遊の討伐対象')
    for(const data of targets)options.add(new Option(data===earthGanmelTrio?'ガンベル3体':data.name,data.id))
    const requested=new URLSearchParams(location.search).get('hunt')
    if(targets.some(target=>target.id===requested))options.value=requested!
    const play=document.createElement('button')
    play.textContent='ミミックで挑戦';play.id='trial-start';play.className='primary'
    play.onclick=()=>{
      audio.unlock();selectedMonster=targets.find(target=>target.id===options.value)??ganmel
      selectedHunter='mimic';ui.selectMonster(selectedMonster);switchTo('paused');void startHunt('retry')
    }
    const selection=document.createElement('div')
    selection.className='trial-selection';selection.append(options,play)
    document.querySelector('#panel')!.prepend(selection)
  }
  if(next==='title' && sniperTrial)mountSniperTrial()
  if (next==='layout') {
    targeting.renderPreview()
    controlsLayout.open()
    showBattlePreview()
  } else {
    controlsLayout.close()
    controlsLayout.refresh()
  }
  if (next==='joystick') {
    joystickEditor.open(document.querySelector('#panel')!,maxTargetSlots)
  }
  if(next===null || next==='movie') targeting.render(battle)
  playStartCue()
  if(next==='victory') audio.play('quest-clear')
  if(next==='failure') audio.play('quest-failed')
  if(next==='title') void checkForAppUpdate(atTitle)
}
function playStartCue() {
  if (screen!==null || !startCuePending) return
  startCuePending=false
  audio.play('quest-start')
  if(openingPending) {
    audio.play(openingPending)
    openingPending=undefined
  }
}
function arenaFor(id?:FieldId) {
  const config=fieldFor(id)
  let field=fields.get(config.id)
  if(!field) {
    field=new Arena(config)
    fields.set(config.id,field)
  }
  return field
}

function battleKey(monster:MonsterData, field:Arena) {
  // The title demo can share a monster and field with a hunt, but not its HP tuning.
  return `${monster.id}:${field.data.id}:${monster.hp}:${monster.soloImpactTuned?'solo':'stock'}`
}

async function loadBattle(data:MonsterData, field:Arena, fieldReady?:Promise<boolean>, instance='') {
  const key=battleKey(data,field)+instance
  const latestSolo=instance===''||instance.startsWith('/relay/')
  const cached=battles.get(key)
  if(cached){
    // Refresh recency without allocating a replacement.
    battles.delete(key);battles.set(key,cached)
    return cached
  }
  const scope=new Scene()
  const factory=await encounterFactory(data)
  const next=factory
    ? await factory.create({data,field,fieldReady,scope,hunter,fx,quality,latestSolo,game})
    : new Battle((await Promise.all([MonsterModel.load(data),fieldReady]))[0],hunter,field,fx,greatsword)
  rememberBattle(key,next,scope)
  return next
}

function updateArena() {
  const next=battle.field
  if(next!==arena) {
    arena.deactivate(true)
    arena=next
    arena.activate(scene)
    camera.setArena(arena)
    applyQuality(quality)
  }
}

function openHunterSelection() {
  previewHunter=selectedHunter
  warmHunterModule(previewHunter)
  void prepareAppearance(previewHunter,effectQuality(quality)==='low').catch(()=>{})
  skinMessage=''
  switchTo('hunters')
  const quest=guildQuest?.hunt.monster??selectedMonster
  const members=sequentialMembers(quest)
  const first=members?.[0]??quest
  const config=fieldFor(templeTrial && quest.id==='kouencho'?'FIELD_002':quest.fieldId)
  const field=fields.get(config.id)
  const paths:string[]=[]
  if(!field?.isPrepared && typeof config.landscape==='object') paths.push(config.landscape.path)
  const instance=members?stageInstance(quest.id,0):''
  if(first.model && (!field || !battles.has(battleKey(first,field)+instance)))
    paths.push(first.id===mr4Momimomi.id&&effectQuality(quality)==='low'?'models/momimomi/autumn-mobile.glb':first.model)
  void encounterFactory(first)?.catch(error=>console.warn('Encounter preload',first.id,error))
  warmQuestModels(paths)
  audio.unlock()
  void prepareQuestAudio(first,previewHunter)
}

function chooseHunter(value:string) {
  if(screen!=='hunters' || !isHunterId(value) || value===previewHunter) return
  previewHunter=value
  warmHunterModule(value)
  void prepareAppearance(value,effectQuality(quality)==='low').catch(()=>{})
  switchTo('hunters')
}
function chooseSpecialQuest(id:string) {
  const available=screen==='onslaughts'?onslaughtQuests.filter(q=>onslaughtUnlocked(q,extraQuestWon(),darkFlareWon())):
    screen==='events'?quests.filter(quest=>quest.event):[]
  const quest=available.find(candidate=>candidate.monster.id===id)
  if(!quest) return
  selectedMonster=quest.monster
  ui.selectMonster(selectedMonster)
  switchTo('quest')
}

function chooseGuildStory(id:string) {
  if(screen!=='stories') return
  const story=guildStories.find(candidate=>candidate.id===id)
  if(!story) return
  guildStory=story
  guildProgress=readGuildProgress(story)
  guildRank=guildProgress.rank
  switchTo('guild')
}
function chooseGuildRank(rank:number) {
  if(screen!=='guild' || !Number.isSafeInteger(rank) || rank<1 || rank>guildProgress.rank || rank===guildRank) return
  guildRank=rank
  guildQuest=undefined
  switchTo('guild')
}
function chooseGuildQuest(id:string) {
  if(screen!=='guild') return
  const quest=guildStory?.quests.find(quest=>quest.id===id && quest.rank===guildRank)
  if(!quest || !guildQuestAvailable(quest,guildProgress,guildStory)) return
  guildQuest=quest
  ui.selectMonster(quest.hunt.monster)
  switchTo('guild')
}
document.querySelector('#panel')!.addEventListener('click',async event=>{
  if(!(event.target instanceof Element)||!event.target.closest('[data-directory]'))return
  const at=screen
  if(at!=='hunters' && at!=='quest-menu')return
  try{
    const {directory,showDirectory,extensionQuest}=await import('./content/directory')
    if(screen!==at)return
    showDirectory(at==='hunters'?'hunter':'monster',card=>{
      if(card.kind==='hunter')return isHunterId(card.id) && !hunterUnlockHint(card.id,storyProgress(guildStory,guildProgress))
      return directory.forQuest(card).some(link=>{
        const story=guildStories.find(s=>s.id===link.story)
        if(story){const quest=story.quests.find(q=>q.id===link.id);return !!quest&&guildQuestAvailable(quest,readGuildProgress(story),story)}
        if(link.route==='onslaught'){const quest=onslaughtQuests.find(q=>q.monster.id===link.boss);return !!quest&&onslaughtUnlocked(quest,extraQuestWon(),darkFlareWon())}
        return link.route==='event'||link.route==='extension'
      })
    },async (card,link)=>{
      if(screen!==at)return
      if(!link){chooseHunter(card.id);return}
      if(link.route==='guild'){
        const story=guildStories.find(s=>s.id===link.story)!
        const quest=story.quests.find(q=>q.id===link.id)!
        const progress=readGuildProgress(story)
        if(!guildQuestAvailable(quest,progress,story))return
        guildStory=story;guildProgress=progress;guildRank=quest.rank;guildQuest=quest
        switchTo('guild')
      }else if(link.route==='extension'){
        try{const quest=await extensionQuest(link.id);if(screen!==at)return
          addedQuest=quest;selectedMonster=quest.monster;ui.selectMonster(selectedMonster);switchTo('quest')
        }catch(error){fail(error)}
      }else{
        switchTo(link.route==='event'?'events':'onslaughts');chooseSpecialQuest(link.boss)
      }
    })
  }catch(error){fail(error)}
})
document.querySelector('#panel')!.addEventListener('click',async event=>{
  if(!(event.target instanceof Element)||!event.target.closest('[data-wardrobe]')||screen!=='hunters')return
  const owner=previewHunter
  const {showSkinBrowser}=await import('./skins/browser')
  if(screen!=='hunters'||owner!==previewHunter)return
  await showSkinBrowser(owner,async card=>{
    if(!card||hunterSkins.some(s=>s.id===card.id)){
      await chooseSkin(card?.id??'default')
    }else{
      const {grantSkin}=await import('./skins/inventory')
      await grantSkin('hunter/'+owner,card.id)
      equipId(owner,card.id)
      equippedSkin=savedSkin();equippedFlareSkin=savedSkin('flare')
      skinMessage=card.name+'を装備した'
      switchTo('hunters')
    }
    void prepareAppearance(owner,effectQuality(quality)==='low').catch(()=>{})
  })
})
async function chooseSkin(id:string) {
  const skinScreen=screen
  if((skinScreen!=='skins' && skinScreen!=='hunters') || changingSkin) return
  const target=skinScreen==='skins'?'greatsword':previewHunter
  if(target!=='greatsword'&&target!=='flare'){
    if(id==='default'){equipId(target);switchTo(skinScreen)}
    return
  }
  const skin=hunterSkins.find(candidate=>candidate.id===id && candidate.hunterId===target)
  if(id!=='default' && (!skin || !skinUnlocked(skin))) return
  if(target==='flare'){
    equippedFlareSkin=skin
    saveSkin(skin,'flare')
    flareModel?.setDarkSkin(!!skin)
    skinMessage=skin?`${skin.name}を装備した`:'標準の見た目に戻した'
    switchTo(skinScreen);return
  }
  if(skinScreen==='hunters' && skin===equippedSkin && equippedId(target)===skin?.id) return
  changingSkin=true
  skinMessage=''
  const loading=hunter.costumeNeedsLoading(skin)
  if(loading)switchTo(skinScreen)
  try {
    // Give the loading indicator a paint before the first asset decode.
    if(loading)await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
    await hunter.equipSkin(skin,true)
    equippedSkin=skin
    saveSkin(skin)
    skinMessage=skin?`${skin.name}を装備した`:'標準の見た目に戻した'
  } catch {
    skinMessage='スキンを読み込めなかった。もう一度試してほしい。'
  } finally {
    changingSkin=false
    if(screen===skinScreen) switchTo(skinScreen)
  }
}
async function loadMonsterIntro(id: string) {
  const cached = introCache.get(id)
  if (cached) return cached
  const load = introLoaders.get(id)
  if (!load) return undefined
  const pending=load().catch(error=>{
    introCache.delete(id)
    console.warn('モンスターの登場演出を読み込めなかった',error)
    return undefined
  })
  introCache.set(id,pending)
  return pending
}
function playMonsterIntro(shot: MonsterIntro, soundtrack?: IntroSoundtrack) {
  return new Promise<boolean>(resolve => {
    switchTo('intro')
    shot.reset()
    hunter.root.visible=false
    hunterShadow.mesh.visible=false
    bossShadow.mesh.visible=false
    scene.add(shot.root)
    introName.textContent=battle.monster.data.name
    introOverlay.dataset.monster=battle.monster.data.id
    introOverlay.hidden=false
    introOverlay.style.setProperty('--intro-title','0')
    introOverlay.style.setProperty('--intro-dark','1')
    introPlaySound.hidden=true
    introSkip.focus({preventScroll:true})
    activeIntro={shot,soundtrack,time:0,finish:()=>{
      const opening=openingVoices[battle.monster.data.id]
      const playedOpening=shot.openingVoiceStarted || (!!opening && (soundtrack?.time??0)>=opening.end)
      soundtrack?.stop()
      activeIntro=undefined
      introOverlay.hidden=true
      scene.remove(shot.root)
      hunter.root.visible=true
      hunterShadow.mesh.visible=true
      battle.reset(); camera.reset(battle)
      switchTo('loading',shot.openingVoiceStarted?opening?.cue:undefined)
      resolve(playedOpening)
    }}
    if(!document.hidden) soundtrack?.play()
    resize()
    latest=performance.now()
  })
}
introSkip.addEventListener('click', () => activeIntro?.finish())
introPlaySound.addEventListener('click', () => activeIntro?.soundtrack?.play())

function questAudioCues(data:MonsterData,hunterId:HunterId) {
  const voiceCues=Object.values(data.attacks??{}).flatMap(attack=>attack.voice?[attack.voice]:[])
  if(hunterId==='mimic')voiceCues.push('mimic-snap','mimic-counter','mimic-charge','mimic-launch')
  if(isUtsumania(data)||data.id===mr4ShoreTrio.id)voiceCues.push(...Object.values(curseVoices))
  if(data.id===mr4Dokudoku.id)voiceCues.push(...kokkoVoiceCues)
  if(data.id===mr4Momimomi.id)voiceCues.push(...momimomiVoiceCues,'maple-rustle','maple-omen','maple-impact','maple-echo-a','maple-echo-b')
  if(data.id===mr4Mascute.id)voiceCues.push(...mascuteVoiceCues,...ghostCues)
  if(data.id===mr4Makua.id)voiceCues.push(...Object.values(makuaVoice))
  if(isWraith(data)||data.id===mr4ShoreDuo.id)voiceCues.push(...Object.values(wraithVoices))
  if(isGaldhand(data)||data.id===mr4HeianDuo.id)voiceCues.push(...galdhandVoiceCues)
  if(isDosPou(data)||data.id===mr4TemplePaper.id)voiceCues.push(...pouVoiceCues)
  if(data.rageVoice) voiceCues.push(data.rageVoice)
  if(isTarunruVariant(data))voiceCues.push('tarunru-voice-spin','tarunru-voice-rush')
  if(isDarkFlare(data))for(const summon of createDarkFlareSummons(quests.map(q=>q.monster))) {
    voiceCues.push(...questAudioCues(summon,hunterId))
  }
  if(data.id===kogobonEmperor.id) voiceCues.push(...Object.values(kogobonVoices))
  if(data.id===emperor.id) voiceCues.push(...Object.values(emperorMoves).map(move=>move.voice))
  if(data.id===kouper.id || data.id===paperAndRaven.id || data.id===mr4TemplePaper.id) voiceCues.push(...Object.values(kouperVoices))
  if(data.id===raven.id || data.id===paperAndRaven.id) voiceCues.push(...Object.values(ravenVoices.normal))
  if(isRavenEmperor(data)) voiceCues.push(...Object.values(ravenVoices.emperor))
  if(data.id===revotenshi.id || data.id===veteran.id || data.id===mr4HeianDuo.id) voiceCues.push(...Object.values(revotenshiVoices))
  if(data.id===kouencho.id || data.id===mr4Enen.id) voiceCues.push(...Object.values(kouenchoVoices))
  if(data.id===ganmel.id || data.id===earthGanmelTrio.id) voiceCues.push(...Object.values(ganmelVoices))
  return [...new Set(voiceCues)]
}
function recordedQuestOpening(data:MonsterData) {
  return data.id===mr4Mascute.id?mascuteVoices.intro:data.id===mr4Makua.id?makuaVoice.intro:
    (isWraith(data)||data.id===mr4ShoreDuo.id)?wraithVoices.intro:
    isUtsumania(data)?curseVoices.intro:isGaldhand(data)?galdhandVoice.intro:
    isDosPou(data)?pouVoice.intro:undefined
}

function prepareQuestAudio(data:MonsterData,hunterId:HunterId,fireballIntro=false) {
  const cues=questAudioCues(data,hunterId)
  const opening=recordedQuestOpening(data)??openingVoices[data.id]?.cue
  const critical:Parameters<BattleAudio['play']>[0][]=opening?[opening]:[]
  if(fireballIntro) critical.push('kouencho-voice-shot')
  audio.limitQuestVoices([...cues,...critical])
  return audio.ready([...new Set([...cues,...critical])])
}

async function attachInvestigationEffects(field:Arena) {
  if(!investigation)return
  const {applyQuestWeather}=await import('./investigation/weather/stage5')
  const selected=investigation.selected()
  const {applyPersonal}=await import('./investigation/specific/adapter')
  applyPersonal(selected,battle,sequential?.index??0)
  const {attachExtensions,builtinQuest}=await import('./investigation/extensions/registry')
  await attachExtensions(battle,selected.anomalies,sequential?.index??0)
  const q=builtinQuest(selected)
  applyQuestWeather(q,{arena:field,battle,scene,
    sound:(kind,at)=>{
      fx.sound(kind==='meteors'?'earth-slam':kind==='thunder'||kind==='rain'?'beam-release':kind==='frost'?'crystal':'air-pressure',at,.48)
      if(kind==='meteors'&&at.distanceToSquared(battle.p)<42)fx.shake=Math.max(fx.shake,.12)
    }},effectQuality(quality)==='low')
  const {applyQuestTerrain}=await import('./investigation/terrain/stage5')
  applyQuestTerrain(q,{arena:field,battle,scene,clock:investigation.elapsedSeconds,
    sound:(cue,at)=>fx.sound(cue,at,.46)},effectQuality(quality)==='low')
  const {applyQuestSpace}=await import('./investigation/space/stage5')
  applyQuestSpace(q,{arena:field,battle,scene,clock:investigation.normalElapsedSeconds,
    sound:(cue,at)=>fx.sound(cue,at,.40)},effectQuality(quality)==='low')
}

async function advanceSequentialStage(run:SequentialHunt) {
  if(run.advancing||run.index+1>=run.members.length)return
  run.advancing=true
  const previous=battle,carry=previous.captureSequentialCarry(),field=previous.field
  const index=run.index+1,data=run.members[index]
  switchTo('loading')
  previous.clearWeather()
  try{
    const q=run.investigation?investigation?.selected():undefined
    const stage=q?(await import('./investigation/specific/adapter')).prepareTarget(q,data,index):data
    const instance=stage.investigation?'/investigation/'+q!.id+'/'+index:stageInstance(run.quest.id,index,run.investigation)
    const [next]=await Promise.all([
      loadBattle(stage,field,field.prepare(),instance),
      prepareQuestAudio(data,selectedHunter),
    ])
    if(sequential!==run||!isLoading())return
    scene.remove(...previous.sceneModels.map(model=>model.root))
    previous.selectHunter();previous.reset()
    fx.clear()
    battle=next
    scene.add(...battle.sceneModels.map(model=>model.root))
    run.configure(battle);battle.reset();battle.continueSequentialFrom(carry)
    run.index=index;run.advancing=false;syncRelayProgress()
    battle.callout=`第${index+1}戦 · ${data.name}`
    camera.reset(battle)
    trimHuntCache()
    if(run.investigation)await attachInvestigationEffects(field)
    if(sequential!==run||!isLoading())return
    // Let each stage introduce its own monster, even when the group had a different opening.
    const opening=recordedQuestOpening(data)??openingVoices[data.id]?.cue
    battle.onRecordedOpening?.(!!opening)
    if(testMode)Object.assign((window as unknown as {huntTest?:object}).huntTest??{},{battle})
    switchTo(null)
    if(opening)audio.play(opening)
    ui.status(battle,battle.lock)
  }catch(error){fail(error)}
}

async function startHunt(mode: 'start' | 'retry' | 'extra' = 'start', confirmedControls=false) {
  if(investigationRoute && (mode!=='start' || !investigation?.selected() || investigation.active))return
  const offer=extraOffer
  if(mode==='extra' ? screen!=='victory' || !offer || !guildQuest :
    mode==='start' ? screen!==(confirmedControls?'basic-controls':'hunters') || changingSkin :
    extraHunt || screen!=='paused' && screen!=='victory' && screen!=='failure') return
  const hunterId=mode==='start'?previewHunter:selectedHunter
  if(!(privateTrial && hunterId==='mimic') && !(sniperTrial && hunterId==='sniper') && hunterUnlockHint(hunterId,storyProgress(guildStory,guildProgress))) return
  const pendingExtra=mode==='extra'?offer:undefined
  if(!investigation && !guildQuest && selectedOnslaught() && !onslaughtReady()) return
  if(!pendingExtra && guildQuest && !guildQuestAvailable(guildQuest,guildProgress,guildStory)) return
  // Combat fixtures can jump straight into battle. The onboarding test opts in.
  const normalDeparture=!investigation && mode==='start' && !testOpponent && (!testMode || testFirstQuestControls)
  if(normalDeparture && !confirmedControls && !hasEnteredFirstQuest() &&
    !guildStories.some(story=>readGuildProgress(story).cleared.length>0) && !extraQuestWon() && !darkFlareWon()) {
    basicControlsFrom='hunters'
    switchTo('basic-controls')
    return
  }
  if(pendingExtra) {
    selectedMonster=pendingExtra.kind==='dark-flare'?darkFlare:veteranQuest.monster
    ui.selectMonster(selectedMonster)
    guildResult=''
  } else if(guildQuest) {
    selectedMonster=guildQuest.hunt.monster
    guildResult=''
  }
  extraOffer=undefined
  selectedHunter=hunterId
  sequential=undefined;syncRelayProgress()
  switchTo('loading')
  // Safari requires the first play() call inside the Start/Retry tap.
  audio.start(battleTrack(selectedMonster))
  const bossId=selectedMonster.id
  const repeat=mode==='retry'||encounteredThisSession.has(bossId)
  const premiere=!repeat && quality!=='minimum' && !testOpponent ? premiereForBoss(bossId):undefined
  const intro = !repeat && !testOpponent && introLoaders.has(bossId)
  const delayedMusic=!!(intro||premiere||!repeat&&bossId===mr4Momimomi.id)
  if(delayedMusic) audio.pauseMusic()
  const trackFile=intro?introTracks[selectedMonster.id]:undefined
  const sfxVolume=audio.volume('sfx')
  const soundtrack=trackFile && sfxVolume?new IntroSoundtrack(trackFile,sfxVolume):undefined
  try {
    if(premiere) premierePlayer.prime(premiere)
    const field=arenaFor(investigation?.selected()?.fieldId ?? (templeTrial && selectedMonster.id==='kouencho'?'FIELD_002':selectedMonster.fieldId))
    const fieldReady=field.prepare()
    const investigated=investigation?.selected()
    const members=investigated&&investigated.targetCount>1
      ? investigation!.monsters().map(investigationSequentialMember)
      : sequentialMembers(selectedMonster)
    appearance?.dispose();appearance=undefined
    const first=members?.[0]??selectedMonster
    const prepared=investigated?(await import('./investigation/specific/adapter')).prepareTarget(investigated,first,0):first
    const instance=prepared.investigation?'/investigation/'+investigated!.id:members?stageInstance(selectedMonster.id,0,!!investigated):''
    const [next,configure,fieldLoaded,shot,skinSpec]=await Promise.all([
      loadBattle(prepared,field,fieldReady,instance),
      prepareHunter(hunterId,{
        hunter,
        async flare(){
          flareModel??=await FlareModel.load(effectQuality(quality)==='low')
          flareModel.setDarkSkin(!!equippedFlareSkin)
          return flareModel
        },
        async reaper(){ return reaperModel??=await ReaperModel.load() },
      }),
      fieldReady,
      intro && !premiere ? loadMonsterIntro(selectedMonster.id) : undefined,
      prepareAppearance(hunterId,effectQuality(quality)==='low').catch(error=>{console.warn('Skin fallback',equippedId(hunterId),error);return undefined}),
      hunter.equipSkin(selectedHunter==='greatsword'?equippedSkin:undefined).catch(()=>hunter.equipSkin()),
      prepareQuestAudio(members?.[0]??selectedMonster,selectedHunter,!!intro && bossId===kouencho.id),
      audio.prepareAmbiance(field.data.ambiance),
    ])
    if(!isLoading()) return
    if(pendingExtra?.kind==='veteran' && !await acceptExtraQuest(pendingExtra.token)) {
      selectedMonster=guildQuest!.hunt.monster
      ui.selectMonster(selectedMonster)
      guildResult='挑戦権を確認できなかった'
      switchTo('victory')
      return
    }
    if(!isLoading()) return
    extraHunt=pendingExtra?.kind
    if(battle!==next) {
      battle.reset()
      battle.selectHunter()
      scene.remove(...battle.sceneModels.map(model=>model.root))
      battle=next
      scene.add(...battle.sceneModels.map(model=>model.root))
    }
    if(members?.length&&members.length>1)sequential={quest:selectedMonster,members,index:0,advancing:false,investigation:!!investigated,configure}
    syncRelayProgress()
    configure(battle)
    if(skinSpec?.layers.length){
      try{
        const {SkinAppearance}=await import('./skins/appearance')
        appearance=await SkinAppearance.attach(skinSpec,name=>hunter.appearanceTarget(name))
        appearance.sample('intro',0,audio.volume('sfx')/100)
      }catch(error){console.warn('Skin fallback',equippedId(hunterId),error)}
    }
    updateArena()
    trimHuntCache()
    battle.reset(); camera.reset(battle)
    let playedOpening=false
    if(fieldLoaded && typeof field.data.landscape==='object') {
      if(quality!=='minimum') field.warmTextures(renderer)
      await renderer.compileAsync(scene,camera.camera)
    }
    renderer.render(scene,camera.camera)
    if(premiere) {
      if(await premierePlayer.waitForStart() && isLoading()) await premierePlayer.show(premiere,false,sfxVolume)
    } else if(shot) playedOpening=await playMonsterIntro(shot,soundtrack)
    else soundtrack?.stop()
    if(!isLoading()) return
    if(testMode) Object.assign(window,{huntTest:{battle,camera,renderer,input,fx,scene,ui,targeting,progress:()=>sequential&&({id:sequential.quest.id,index:sequential.index,total:sequential.members.length}),diagnostics:()=>({quality,fields:fields.size,battles:battles.size,assets:[...battles.values()].map(x=>x.questData.id),shadow:renderer.shadowMap.enabled})}})

    rankingRun=undefined
    const request=!rankedHunters.some(id=>id===selectedHunter) || addedQuest || investigation || testMode || swordTest || templeTrial || flarePrototype || offlineHunt || privateTrial || sniperTrial || import.meta.env.VITE_TACHI_TRIAL==='1' || selectedEvent() || extraHunt ? undefined : beginRun(huntQuestId(),selectedHunter).catch(()=>undefined)
    if(!isLoading()) return
    rankingRequest=request
    void request?.then(run=>{
      if(rankingRequest===request) {
        rankingRun=run
        rankingRequest=undefined
      }
    })
    rankingResult=undefined
    clearResult=undefined
    handledEventVictory=false
    huntStarted=investigation || (selectedEvent()&&selectedMonster.id!==utsumania.id)||extraHunt?undefined:performance.now()
    const openingMonster=members?.[0]??selectedMonster
    const recordedOpening=recordedQuestOpening(openingMonster)
    openingPending=recordedOpening??(playedOpening?undefined:openingVoices[openingMonster.id]?.cue)
    battle.onRecordedOpening?.(!!openingPending)
    startCuePending=true
    if(investigation){
      await attachInvestigationEffects(field)
      await investigation.begin(selectedHunter)
    }
    if(delayedMusic && battle.resumeIntroMusic)audio.start(battleTrack(selectedMonster))
    encounteredThisSession.add(bossId)
    if(normalDeparture) rememberFirstQuest()
    switchTo(null)
    ui.status(battle,battle.lock)
  } catch(error) { soundtrack?.stop(); fail(error) }
  finally { if(premiere) premierePlayer.finish() }
}
function prepareGalleryMovie(event:Event) {
  if(screen!=='movies' || !(event.target instanceof Element)) return
  const id=event.target.closest<HTMLElement>('[data-movie]')?.dataset.movie
  if(id) premierePlayer.prepare(publicPremieres().find(movie=>movie.id===id))
}
document.addEventListener('pointerdown',prepareGalleryMovie)
document.addEventListener('focusin',prepareGalleryMovie)

async function watchMovie(id:string) {
  if(screen!=='movies') return
  const premiere=publicPremieres().find(entry=>entry.id===id)
  if(premiere){
    switchTo('intro')
    await premierePlayer.show(premiere,true,audio.volume('sfx'))
    if((screen as Screen|null)==='intro') switchTo('movies')
    return
  }
  const movie=huntMovies.find(entry=>entry.id===id)
  if(!movie) return
  sequential=undefined;syncRelayProgress()
  switchTo('loading')
  audio.limitQuestVoices()
  audio.start(battleTrack(summitTrio))
  try {
    const field=arenaFor(summitTrio.fieldId)
    const ready=field.prepare()
    const [replay,next,reaper,meganesama]=await Promise.all([
      loadMovie(movie),loadBattle(summitTrio,field,ready),
      movie.hunter==='reaper'?(reaperModel??ReaperModel.load()):undefined,
      movie.hunter==='mimic'?loadMeganesama():undefined,
      hunter.equipSkin(undefined).catch(()=>undefined),
      audio.ready(), audio.prepareAmbiance(field.data.ambiance),
    ])
    if(!isLoading()) return
    if(reaper) reaperModel=reaper
    if(battle!==next) {
      battle.reset()
      battle.selectHunter()
      scene.remove(...battle.sceneModels.map(model=>model.root))
      battle=next
      scene.add(...battle.sceneModels.map(model=>model.root))
    }
    battle.selectHunter(undefined,reaper,false,meganesama)
    updateArena()
    trimHuntCache()
    battle.reset(); camera.reset(battle)
    activeMovie=replay
    if(testMode) Object.assign(window,{huntMovieTest:{battle,camera,fx,replay,present:presentMovie,
      freeze(){ replay.paused=true },
    }})
    switchTo('movie')
    presentMovie()
  } catch(error) { fail(error) }
}

function presentMovie() {
  const movie=activeMovie
  if(!movie) return
  movieToggle.dataset.paused=String(movie.paused||movie.ended)
  movieToggle.setAttribute('aria-label',movie.ended?'最初から再生':movie.paused?'再生':'一時停止')
  movieProgress.max=movie.movie.ticks
  movieProgress.value=Math.min(movie.tick,movie.movie.ticks)
  movieStick.style.setProperty('--movie-stick-x',movie.axisX*100+'%')
  movieStick.style.setProperty('--movie-stick-y',movie.axisY*100+'%')
  for(const button of movieButtons) button.toggleAttribute('data-movie-held',movie.lit(button.dataset.action??''))
  if(!battle.outcome) targeting.render(battle)
  ui.status(battle,battle.lock)
}

function restartMovie() {
  if(!activeMovie || screen!=='movie') return
  audio.stopEffects()
  activeMovie.reset()
  battle.reset(); camera.reset(battle)
  accumulator=0
  targeting.clear()
  presentMovie()
  dirty=true
  audio.resume()
}

function leaveMovie() {
  activeMovie=undefined
  battle.reset(); battle.selectHunter()
  scene.remove(...battle.sceneModels.map(model=>model.root))
  battle=titleBattle
  battle.reset()
  scene.add(...battle.sceneModels.map(model=>model.root))
  updateArena()
  trimHuntCache()
  for(const button of movieButtons) button.removeAttribute('data-movie-held')
  void audio.prepareAmbiance()
  switchTo('movies')
}

function toggleMovie() {
  if(!activeMovie || screen!=='movie') return
  if(activeMovie.ended) { restartMovie(); return }
  activeMovie.paused=!activeMovie.paused
  accumulator=0
  if(activeMovie.paused) { audio.pauseMusic(); audio.stopEffects() }
  else audio.resume()
  presentMovie()
  dirty=true
}
document.querySelector('#movie-close')!.addEventListener('click',()=>command('movie-exit'))
document.querySelector('#movie-toggle')!.addEventListener('click',toggleMovie)
document.querySelector('#movie-restart')!.addEventListener('click',restartMovie)

function leaveExtra() {
  if(extraHunt && guildQuest) {
    battle.reset()
    selectedMonster=guildQuest.hunt.monster
    ui.selectMonster(selectedMonster)
  }
  extraHunt=undefined
  extraOffer=undefined
}

function endInvestigation(outcome:'clear'|'death'|'timeout'|'retire') {
  if(!investigation?.active) return
  battle.clearWeather()
  // Read the deadline before pausing the screen or accepting a victory.
  const pending=investigation.finish(outcome)
  switchTo('loading')
  void pending.catch(error=>{
    fail(error)
    const retry=document.createElement('button')
    retry.textContent='戦闘結果の保存を再試行'
    retry.onclick=()=>endInvestigation(outcome)
    document.querySelector('#panel')!.append(retry)
  })
}

function command(action: Command) {
  if(action==='refresh') { location.reload(); return }
  if(!battle) return
  switch(action) {
    case 'investigation':
      if(screen==='quest-menu') { const url=new URL(location.href);url.searchParams.set('investigation','');location.assign(url) }
      break
    case 'investigation-retire':
      if(screen==='paused') endInvestigation('retire')
      break
    case 'movies':
      if(screen==='title') switchTo('movies')
      break
    case 'movie-exit':
      if(screen==='movie') leaveMovie()
      break
    case 'title':
      leaveExtra()
      guildStory=undefined
      guildProgress=readGuildProgress()
      guildQuest=undefined
      huntStarted=undefined; startCuePending=false
      void audio.prepareAmbiance()
      battle.selectHunter(); battle.reset()
      if(battle!==titleBattle) {
        scene.remove(...battle.sceneModels.map(model=>model.root))
        battle=titleBattle
        battle.reset()
        scene.add(...battle.sceneModels.map(model=>model.root))
        updateArena()
      }
      trimHuntCache()
      switchTo('title')
      break
    case 'quest-menu':
      addedQuest=undefined
      if(!changingSkin && (screen==='title' || screen==='stories' || screen==='events' || screen==='onslaughts' || screen==='quest' || screen==='victory' || screen==='failure')) {
        leaveExtra()
        guildQuest=undefined
        switchTo('quest-menu')
      }
      break
    case 'story-prev':
    case 'story-next':
      if(screen==='stories') {
        storyIndex=(storyIndex+(action==='story-next'?1:-1)+guildStories.length)%guildStories.length
        switchTo('stories')
      }
      break
    case 'normal-entry':
      if(screen==='quest-menu' || screen==='guild') {
        guildStory=undefined
        guildProgress=readGuildProgress()
        guildQuest=undefined
        switchTo('stories')
      }
      break
    case 'onslaught':
      if(screen==='quest-menu' || screen==='quest' || (screen==='victory' || screen==='failure') && selectedOnslaught() && !extraHunt) switchTo('onslaughts')
      break
    case 'event':
      if(screen==='quest-menu' || screen==='quest') switchTo('events')
      break
    case 'extra-accept': void startHunt('extra'); break
    case 'extra-decline':
      if(screen==='victory' && extraOffer) { extraOffer=undefined; switchTo('victory') }
      break
    case 'guild':
      leaveExtra()
      if(guildQuest) {
        if(guildQuest.rank!==guildRank) guildQuest=undefined
        switchTo('guild')
      }
      break
    case 'hunter-back':
      if(screen==='hunters' && !changingSkin) switchTo(investigation?'investigation':guildQuest?'guild':'quest')
      break
    case 'skins':
      if(screen==='title') {
        skinMessage=''
        switchTo('skins')
        if(equippedSkin) void chooseSkin(equippedSkin.id)
      }
      break
    case 'quest': if(screen==='quest-guide') switchTo('quest'); break
    case 'quest-guide': if(screen==='quest') switchTo('quest-guide'); break
    case 'rankings':
    case 'boss-rankings':
      if(screen==='title' || screen==='guild' && guildQuest || screen==='quest' && onslaughtReady() ||
        screen==='victory' && !selectedEvent() && !extraHunt && !extraOffer) {
        rankingFrom=screen
        switchTo(action)
      }
      break
    case 'ranking-back': switchTo(rankingFrom); break
    case 'start':
      if((screen==='guild' && guildQuest && guildQuestAvailable(guildQuest,guildProgress,guildStory)) ||
        (screen==='quest' && (addedQuest || selectedEvent() || onslaughtReady()))) openHunterSelection()
      break
    case 'deploy': void startHunt(); break
    case 'basic-controls':
      if(screen==='paused') {
        basicControlsFrom='paused'
        switchTo('basic-controls')
      }
      break
    case 'basic-controls-back':
      if(screen==='basic-controls') {
        switchTo(basicControlsFrom)
        document.querySelector<HTMLElement>(basicControlsFrom==='hunters'?'[data-cmd="deploy"]':'[data-cmd="basic-controls"]')?.focus({preventScroll:true})
      }
      break
    case 'basic-controls-deploy':
      if(screen==='basic-controls' && basicControlsFrom==='hunters') void startHunt('start',true)
      break
    case 'retry': void startHunt('retry'); break
    case 'resume': switchTo(null); break
    case 'control-menu': if(screen==='title') switchTo('control-menu'); break
    case 'layout':
    case 'joystick':
      if(screen==='control-menu') switchTo(action)
      break
    case 'help':
      if(screen==='title' || screen==='paused' || (screen==='hunters' && !changingSkin)) {
        helpFrom=screen
        switchTo('help')
      }
      break
    case 'settings':
      if(screen==='title' || screen==='paused') {
        settingsFrom=screen
        switchTo('settings')
      }
      break
    case 'back': switchTo(screen==='control-menu'?'title':screen==='settings'?settingsFrom:helpFrom); break
  }
}
function resize() {
  controlsLayout.refresh()
  joystickEditor.refresh()
  if(!renderer || !camera) return
  const w=game.clientWidth,h=game.clientHeight
  if (!w || !h) return
  dirty=true
  const {ratio,maxPixels}=renderQuality[quality]
  const bounded=Math.min(devicePixelRatio||1,ratio,Math.sqrt(maxPixels/(w*h)))
  renderer.setPixelRatio(bounded)
  renderer.setSize(w,h,false)
  camera.resize(w,h)
  if (activeIntro) {
    activeIntro.shot.camera.aspect=w/h
    activeIntro.shot.camera.updateProjectionMatrix()
  }
  bloom?.resize(w,h)
  if (screen==='layout') showBattlePreview()
}

function showBattlePreview() {
  camera.reset(battle)
  ui.status(battle,battle.lock)
  targeting.renderPreview()
}
function applyQuality(next: Quality) {
  quality=next
  battle?.weatherQuality(effectQuality(next)==='low')
  try { localStorage.setItem('shiosai-quality',next) } catch { /* Optional preference. */ }
  if(!renderer) return
  const {shadowSize:size,particles}=renderQuality[quality]
  renderer.shadowMap.enabled=size>0
  if (!size) { arena.sun.shadow.dispose(); arena.sun.shadow.map=null }
  if (size && arena.sun.shadow.mapSize.x!==size) {
    arena.sun.shadow.map?.dispose(); arena.sun.shadow.map=null
    arena.sun.shadow.mapSize.set(size,size)
  }
  arena.sun.shadow.needsUpdate=true
  fx.limit=particles
  if(effectQuality(quality)==='low' && bloom){bloom.dispose();bloom=undefined}
  for(const encounter of battles.values()) {
    if(encounter===battle || groupActors.get(battle)?.includes(encounter))for(const model of encounter.cachedModels)model.setMinimumDetail(quality==='minimum')
    encounter.onEncounterQuality?.(effectQuality(quality))
  }
  resize()
  if(screen==='settings')trimHuntCache()
}
function frame(now: number) {
  if(screen==='error') return
  requestAnimationFrame(frame)
  const elapsed=Math.max(0,(now-latest)/1000); latest=now
  const dt=Math.min(.07,elapsed)

  if (activeIntro) {
    if(document.hidden) return
    const {shot,finish,soundtrack}=activeIntro
    const native=!!soundtrack && soundtrack.playback!=='fallback'
    introPlaySound.hidden=!soundtrack?.needsGesture
    const amount=native && !soundtrack.ended
      ? Math.max(0,Math.min(.25,soundtrack.time-activeIntro.time))
      : Math.min(.25,elapsed)
    activeIntro.time+=amount
    if(shot.advance(amount,arena,battle.monster,native?noIntroCues:audio,introOverlay)) {
      finish()
      return
    }
    renderer.toneMappingExposure=1.17
    updateShadows(now)
    renderer.render(scene,shot.camera)
    return
  }
  if(input.take('pause') && battle) {
    if(screen==='movie') toggleMovie()
    else if(screen==='basic-controls') command('basic-controls-back')
    else if(!battle.outcome && screen===null) switchTo('paused')
    else if(screen==='paused') switchTo(null)
  }
  if(screen===null) {
    if(investigation?.timedOut()){endInvestigation('timeout');return}
    if(frameMeter && !document.hidden && !battle.outcome) frameMeter.sample(now)
    const lookX=battle.drinking||battle.sniperReloading||battle.tamaFatigue?0:input.lookX
    input.lookX=0
    audio.setListener(battle.p,camera.yaw)
    accumulator+=dt
    while(accumulator>=step) {
      accumulator-=step
      if(fx.hitstop>0) { input.freezeMimicBuffer(Math.min(step,fx.hitstop));fx.hitstop=Math.max(0,fx.hitstop-step) }
      else { input.atStep(now-accumulator*1000); battle.update(step,input,camera.yaw); input.endFrame(); input.atStep() }
    }
    appearance?.sample(battle.outcome??battle.playerState,battle.outcome?battle.outcomeTime:battle.presentationTime,audio.volume('sfx')/100)
    const intermission=battle.outcome==='victory'&&sequential&&sequential.index+1<sequential.members.length?sequential:undefined
    if(intermission&&battle.outcomeTime>0&&!audio.hasUnfinishedMonsterVoice()){
      void advanceSequentialStage(intermission)
      return
    }
    if(!intermission){
      if(battle.outcome && investigation?.active){endInvestigation(battle.outcome==='victory'?'clear':'death');return}
      if(battle.outcome) audio.pauseMusic()
      if(battle.outcome==='victory' && selectedEvent() && !handledEventVictory) {
        clearEvent(huntQuestId())
        handledEventVictory=true
      }
      if(battle.outcome==='victory' && extraHunt && !guildResult) {
        if(extraHunt==='dark-flare') {
          guildResult=clearEvent(darkFlare.id)
            ?'討伐成功 · 闇堕ちフレアのスキン獲得 · 絶望襲来 解放'
            :'クエストクリア'
        } else {
          const firstClear=!extraQuestWon()
          guildResult=rewardExtraQuest()
            ?firstClear?'称号獲得 · 歴戦の翼を越えし者 · 絶望襲来 解放':'クエストクリア'
            :'討伐完了 · 称号を保存できなかった'
        }
      }
      if(battle.outcome==='victory' && guildQuest && !extraHunt && !guildResult) {
        const rank=guildProgress.rank
        const before=storyProgress(guildStory,guildProgress)
        guildProgress=clearGuildQuest(guildQuest,guildProgress,guildStory)
        if(earthStory() && guildQuest.id==='earth_invasion_008') {
          if(rollDarkFlareExtra()) extraOffer={kind:'dark-flare'}
        } else if(!earthStory() && guildQuest.rank===1 && guildQuest.emergency) {
          const token=rollExtraQuest()
          if(token) extraOffer={kind:'veteran',token}
        }
        guildRank=guildProgress.rank>rank?guildProgress.rank:guildQuest.rank
        guildResult=guildProgress.rank>rank?`マッチランク ${guildProgress.rank} に昇格`:'クエストクリア'
        const after=storyProgress(guildStory,guildProgress)
        for(const [id,label] of [['prankster','スケベなガキ'],['mimic','ミミック'],['sniper','スナイパー'],['naganotama','長野玉']] as const) {
          if(hunterUnlockHint(id,before) && !hunterUnlockHint(id,after)) guildResult+=` · ${label}解放`
        }
      }
      if(battle.outcome==='victory' && huntStarted!==undefined) {
        const boss=huntQuestId()
        const time=Math.max(1,Math.round(performance.now()-huntStarted))
        clearResult={time,previousBest:bestClearTime(boss,selectedHunter)}
        recordClearTime(boss,selectedHunter,time)
        huntStarted=undefined
      }
      if(battle.outcome==='victory' && rankingRun && !rankingResult) {
        rankingResult=finishRun(rankingRun).catch(()=>null)
      }
    }
    camera.update(dt,battle,battle.drinking||battle.sniperReloading||battle.tamaFatigue?0:lookX,fx.shake)
    fx.update(dt,p=>p.project(camera.camera))
    targeting.render(battle)
    uiTimer+=dt
    if(uiTimer>=.05) { ui.status(battle,battle.lock); uiTimer=0 }
    if(!intermission && battle.outcome && battle.outcomeTime>(battle.outcome==='victory'?Math.max(2.45,battle.defeatDuration+.35):1.45)
      && (battle.outcome!=='victory' || !rankingRequest) && !audio.hasUnfinishedMonsterVoice()) {
      switchTo(battle.outcome)
    }
  } else if(screen==='movie' && activeMovie && !activeMovie.paused && !activeMovie.ended && !document.hidden) {
    audio.setListener(battle.p,camera.yaw)
    accumulator+=dt
    try {
      while(accumulator>=step && !activeMovie.ended) {
        accumulator-=step
        activeMovie.advance(battle,camera,fx)
      }
    } catch(error) { fail(error); return }
    uiTimer+=dt
    if(uiTimer>=.05||activeMovie.ended) { presentMovie(); uiTimer=0 }
    if(activeMovie.ended) audio.pauseMusic()
  } else if(screen==='skins'&&dirty) {
    hunter.pose('idle',0,0,0,0)
    camera.previewHunter(battle.p)
  } else if(screen==='title'||screen==='help'&&helpFrom==='title') {
    titleTime+=dt
    battle.monster.animate('idle',dt)
    camera.update(dt,battle,0,0,false,titleTime+.01)
  }
  battle.onEncounterFrame?.(dt,screen===null && !battle.outcome)
  const moving=screen===null||screen==='movie'&&!!activeMovie&&!activeMovie.paused&&!document.hidden||screen==='title'||screen==='help'&&helpFrom==='title'
  if (dirty||moving) {
    if (moving) arena.updateScenery(dt,renderQuality[quality].sceneryHz)
    renderer.toneMappingExposure=1.17*(1-battle.fieldDarkness)
    hunterShadow.follow(battle.p,.64)
    const shadowModels=battle.shadowModels
    for(const [index,shadow] of partnerShadows.entries()) {
      const partner=shadowModels[index+1]
      shadow.mesh.visible=!!partner && partner.root.visible
      if(partner) shadow.follow(partner.root.position,battle.partnerShadowSize ?? .72)
    }
    const shadowBoss=shadowModels[0]??battle.monster
    bossShadow.mesh.visible=shadowBoss.root.visible
    bossShadow.follow(shadowBoss.root.position,battle.bossShadowSize ?? (battle.bossState==='attack' && battle.callout==='跳躍プレス'?.46:.72))
    updateShadows(now,dirty)
    const runtimes=battle.bloomRuntimes ?? []
    const glowing=runtimes.filter(runtime=>runtime.glowing)
    if((quality==='medium'||quality==='high') && glowing.length && renderer.extensions.has('EXT_color_buffer_float')) {
      if(!bloom) {
        bloom=new BreathBloom(renderer,scene,camera.camera,effectData.effects.fire_breath.bloomThreshold)
        bloom.resize(game.clientWidth,game.clientHeight)
      }
      bloom.render(glowing.map(runtime=>runtime.glowLayer),effectData.quality[quality].bloom)
    } else renderer.render(scene,camera.camera)
    dirty=false
  }
}

function fail(error: unknown) {
  battle?.clearWeather()
  console.error(error)
  activeIntro?.finish()
  premierePlayer.finish()
  activeMovie=undefined
  audio.pauseMusic(); audio.stopEffects()
  screen='error'; input.clear(); input.enabled=false
  targeting.clear(); controlsLayout.close(); joystickEditor.close()
  ui.show('error',quality,undefined,error instanceof Error?error.message:'3Dデータを読み込めなかった。')
}
// The balance runner uses the same encounter factory, assets and Controls as a hunt.
async function openBalanceHarness() {
  quality='low'
  scene=new Scene()
  fx=new Effects()
  fx.limit=8
  hunter=new HunterModel()
  scene.add(hunter.root,fx.root)
  const encounters=new Map([...quests,...onslaughtQuests,...guildStories.flatMap(story=>story.quests.map(q=>q.hunt))]
    .map(q=>[q.monster.id,{monster:q.monster,quest:q.name,difficulty:q.difficulty}] as const))
  const fixedId='balance-fixed'
  let mimicModels:Awaited<ReturnType<typeof loadMeganesama>>|undefined
  input.enabled=true
  Object.assign(window,{huntBalance:{
    catalog:[...encounters.values()].map(({monster,quest,difficulty})=>({id:monster.id,name:monster.name,quest,difficulty,hp:monster.hp,model:monster.model,solo:!!monster.soloImpactTuned})),
    async load(id:string,level?:string,_solo=false,modifiers?:import('./investigation/balance').InvestigationModifiers){
      const data=id===fixedId?{...tidebeast,id:fixedId,hp:1e7}:encounters.get(id)?.monster
      if(!data)throw new Error('Unknown balance scenario '+id)
      const field=arenaFor(data.fieldId)
      const ready=field.prepare()
      if(battle){
        battle.selectHunter()
        for(const m of battle.sceneModels)m.root.removeFromParent()
      }
      const profile=level?new (await import('./investigation/balance')).InvestigationBalance(data.id,level,modifiers):undefined
      battle=await loadBattle(profile?{...profile.prepare(data),soloImpactTuned:undefined}:data,field,ready,profile?'/investigation/'+level+'/'+JSON.stringify(modifiers):'')
      const scope=battleRenderRoots.get(battle)
      if(scope)scope.visible=true
      await ready
      scene.add(...battle.sceneModels.map(m=>m.root))
      if(id===fixedId){
        battle['updateBoss']=dt=>{battle.monster.animate('idle',dt)}
        battle['canInterruptBoss']=()=>false
      }
    },
    async equip(id:HunterId){
      if(id==='flare')flareModel??=await FlareModel.load(true)
      if(id==='reaper')reaperModel??=await ReaperModel.load()
      if(id==='mimic')mimicModels??=await loadMeganesama()
      if(id==='sniper')await hunter.prepareSniper()
      if(id==='tachi')await hunter.prepareTachi()
      battle.selectHunter(id==='flare'?flareModel:undefined,id==='reaper'?reaperModel:undefined,id==='prankster',
        id==='mimic'?mimicModels:undefined,id==='sniper',id==='naganotama',id==='tachi')
      input.clear()
      input.flareInput=battle.flare?action=>battle.captureFlareInput(action,input.held('attack')):undefined
      input.greatswordMode=battle.isGreatsword;input.pranksterMode=!!battle.prankster;input.reaperMode=!!battle.reaper
      input.mimicMode=!!battle.mimic;input.sniperMode=battle.sniper;input.tamaMode=battle.naganotama;input.tachiMode=!!battle.tachi
      return {battle,input,fx}
    }
  }})
}
async function init() {
  try {
    if(import.meta.env.DEV && new URLSearchParams(location.search).has('balance-harness')){
      await openBalanceHarness();return
    }
    renderer=new WebGLRenderer({canvas,antialias:!input.coarse&&quality!=='minimum',powerPreference:'high-performance'})
    renderer.outputColorSpace=SRGBColorSpace
    renderer.toneMapping=ACESFilmicToneMapping
    renderer.toneMappingExposure=1.17
    renderer.shadowMap.enabled=true; renderer.shadowMap.type=PCFShadowMap
    renderer.shadowMap.autoUpdate=false
    scene=new Scene()
    arena=arenaFor()
    await arena.prepare()
    arena.activate(scene)
    fx=new Effects(audio); scene.add(fx.root)
    camera=new HuntCamera(arena)
    hunter=new HunterModel()
    battle=titleBattle=await loadBattle(tidebeast,arena)
    const scope=battleRenderRoots.get(titleBattle)
    if(scope)scope.visible=true
    hunterShadow=new ContactShadow(.92,.64); bossShadow=new ContactShadow(1.95,.72)
    partnerShadows=Array.from({length:4},(_,i)=>new ContactShadow(i<2?1.95:1.18,.72))
    for(const shadow of partnerShadows) shadow.mesh.visible=false
    scene.add(hunter.root,battle.monster.root,hunterShadow.mesh,bossShadow.mesh,...partnerShadows.map(shadow=>shadow.mesh))
    camera.reset(battle)
    applyQuality(quality)
    document.addEventListener('visibilitychange',()=>{
      if(activeIntro) {
        latest=performance.now()
        if(document.hidden) activeIntro.soundtrack?.pause()
        else activeIntro.soundtrack?.play()
      }
      if(document.hidden) { premierePlayer.suspend(); audio.pauseMusic(); audio.stopEffects(...fullMonsterVoices) }
      else {
        premierePlayer.resume()
        if(screen===null && !battle.outcome ||
            screen==='movie' && activeMovie && !activeMovie.paused && !activeMovie.ended) audio.resume()
        else if(screen===null||screen==='victory'||screen==='failure')audio.resumeEffects()
        void checkForAppUpdate(atTitle)
      }
    })
    window.addEventListener('pagehide',()=>battle?.clearWeather())
    window.addEventListener('pageshow',event=>{
      if(event.persisted) void checkForAppUpdate(atTitle)
    })
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault()
      fail(new Error('WebGLの描画が停止した。再読み込みで復帰できる。'))
    })
    document.querySelector('#pause')!.addEventListener('click',()=>{ if(screen===null&&!battle.outcome) switchTo('paused') })
    if(testMode) Object.assign(window,{huntTest:{battle,camera,renderer,input,fx,scene,ui,targeting,progress:()=>sequential&&({id:sequential.quest.id,index:sequential.index,total:sequential.members.length}),diagnostics:()=>({quality,fields:fields.size,battles:battles.size,assets:[...battles.values()].map(x=>x.questData.id),shadow:renderer.shadowMap.enabled})}})
    if(testMode) Object.assign(window,{huntTestStart:async (id:HunterId)=>{
      if(!isHunterId(id)) throw new Error('Unknown hunter '+id)
      selectedHunter=previewHunter=id
      selectedMonster=tidebeast
      guildQuest=undefined;extraHunt=undefined;extraOffer=undefined
      ui.selectMonster(tidebeast)
      switchTo('paused')
      await startHunt('retry')
    }})
    const recoverAudio=()=>{
      if(screen===null && !battle.outcome)audio.resume()
      else if(screen===null||screen==='victory'||screen==='failure')audio.resumeEffects()
    }
    window.addEventListener('pointerup',recoverAudio)
    window.addEventListener('keydown',recoverAudio)
    if(investigationRoute) {
      const {investigationMode}=await import('./investigation/ui/mode')
      investigation=await investigationMode(() => audio.volume('sfx'))
      switchTo('investigation')
    } else if(testOpponent) {

      selectedMonster=testOpponent;ui.selectMonster(testOpponent)
      switchTo('hunters')
    } else switchTo('title')
    if(import.meta.env.MODE==='prankster-test') {
      const requested=new URLSearchParams(location.search).get('trial')
      const trial=[tidebeast,mr4Enen,earthGanmelTrio,mr4Momimomi].find(monster=>monster.id===requested)
      if(trial) {
        selectedHunter=previewHunter='prankster'
        selectedMonster=trial
        ui.selectMonster(trial)
        switchTo('paused')
        await startHunt('retry')
      }
    }
    if(import.meta.env.MODE==='tama-test'){
      const id=new URLSearchParams(location.search).get('trial')
      const monster=[...quests.map(q=>q.monster),mr4Enen,mr4Momimomi,mr4Dokudoku,mr4Mascute,mr4Makua,earthGanmelTrio].find(m=>m.id===id)
      if(monster){
        selectedHunter=previewHunter='naganotama';selectedMonster=monster
        ui.selectMonster(monster);switchTo('paused');await startHunt('retry')
      }
    }
    if(import.meta.env.VITE_TACHI_TRIAL==='1'){
      const huntId=new URLSearchParams(location.search).get('hunt')
      const target=[mr4Enen,earthGanmelTrio,mr4Momimomi].find(monster=>monster.id===huntId)
      if(target){
        const play=document.createElement('button')
        play.id='trial-start';play.className='primary';play.textContent='太刀で挑戦 · '+target.name
        play.onclick=()=>{
          audio.unlock();selectedMonster=target;selectedHunter='tachi';ui.selectMonster(target)
          switchTo('paused');void startHunt('retry')
        }
        document.querySelector('#panel')!.prepend(play)
      }
    }
    requestAnimationFrame(frame)
  } catch(error) { fail(error) }
}
void init()
