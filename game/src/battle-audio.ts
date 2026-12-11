import { assetBase } from './content/asset-url'
import { sounds } from './battle-asset-manifest'
import { ravenFullVoices, ravenVoiceCues } from './raven/voice'
import { pouVoice, pouVoiceCues } from './dos-pou/voice'
import { galdhandVoice, galdhandVoiceCues } from './galdhand/voice'
import { kokkoFullVoices, kokkoVoiceCues } from './dokudoku/voice'
import { mascuteFullVoices, mascuteVoiceCues, mascuteVoicePriority } from './mascute/voice'
import { makuaVoice, makuaFullVoices } from './makua/voice'
import { momimomiFullVoices, momimomiVoiceCues } from './momimomi/voice'
import type { MonsterData } from './config'
const cues = {
  'sniper-ready':.54,'sniper-hum':.46,'sniper-scan':.59,'sniper-cell':.57,'sniper-blast':.77,'sniper-snap':.61,
  ...Object.fromEntries(momimomiVoiceCues.map(cue=>[cue,.86])) as Record<typeof momimomiVoiceCues[number],number>,
  'maple-rustle':.62,'maple-omen':.73,'maple-impact':.78,'maple-echo-a':.62,'maple-echo-b':.62,
  ...Object.fromEntries(kokkoVoiceCues.map(cue=>[cue,.82])) as Record<typeof kokkoVoiceCues[number],number>,
  'mascute-head':.72,'mascute-hands':.72,'mascute-shot':.72,'mascute-warp':.72,'mascute-absorb':.72,'mascute-counter':.72,'mascute-sword':.72,'mascute-gun':.72,'mascute-fist':.72,'mascute-rage':.72,'mascute-break':.72,
  ...Object.fromEntries(mascuteVoiceCues.map(cue=>[cue,.86])) as Record<typeof mascuteVoiceCues[number],number>,
  ...Object.fromEntries(Object.values(makuaVoice).map(cue=>[cue,.88])) as Record<typeof makuaVoice[keyof typeof makuaVoice],number>,
  ...Object.fromEntries(ravenVoiceCues.map(cue=>[cue,.88])) as Record<typeof ravenVoiceCues[number],number>,
  ...Object.fromEntries(pouVoiceCues.map(cue=>[cue,.86])) as Record<typeof pouVoiceCues[number],number>,
  ...Object.fromEntries(galdhandVoiceCues.map(cue=>[cue,.87])) as Record<typeof galdhandVoiceCues[number],number>,
  'wraith-voice-intro':.88,'wraith-voice-ambush':.78,'wraith-voice-drop':.79,'wraith-voice-claws':.79,
  'wraith-voice-ultimate':.86,'wraith-voice-rage':.85,'wraith-voice-defeat':.89,
  'utsu-voice-dollBreak':.87,
  'utsu-voice-intro':.94,
  'utsu-voice-leave':.85,
  'utsu-voice-doll':.85,
  'utsu-voice-sweep':.85,
  'utsu-voice-slam':.85,
  'utsu-voice-rage':.85,
  'utsu-voice-diary':.85,
  'utsu-voice-defeat':.93,
  'utsu-sigh':.52, 'utsu-cloth':.48,
  'tachi-kiai-ha':.68,'tachi-kiai-sei':.72,
  'tachi-cut':.72,'tachi-moon':.83,'tachi-parry':.85,'tachi-draw':.7,'tachi-sheathe':.63,
  'mimic-snap':.75,'mimic-counter':.89,'mimic-charge':.62,'mimic-launch':.77,
  'tama-draw':.57,'tama-collapse':.85,
  'sword-light': .61, 'sword-heavy': .72, 'sword-charge': .48, footstep: .31, dodge: .56,
  'guard-raise': .38, 'guard-hit': .79, 'just-guard': .95, 'hit-flesh': .74, 'hit-armor': .68, 'hit-player': .80,
  'magic-charge': .46, 'magic-shot': .64, 'magic-hit': .62,
  'flare-embers':.55, 'flare-1': .69, 'flare-2': .77, 'flare-3': .86,
  'beast-swipe': .63, 'beast-rush': .68, 'beast-spin': .65, 'earth-slam': .74,
  shockwave: .68, 'emperor-impact': .84, 'elastic-slam': .68, 'air-pressure': .71,
  'thorn-volley': .62, 'thorn-explode': .66, 'breath-fire': .68, 'flame-shot': .61,
  'fire-wave': .82, 'wing-dive': .68, vortex: .69, 'beam-charge': .52, 'beam-release': .76,
  'shield-on': .62, 'shield-break': .79, summon: .68, 'metal-swipe': .63,
  'feather-volley': .59, crystal: .52, 'crystal-burst': .68,
  'tarunru-voice-swipe': .83, 'tarunru-voice-rush': .87, 'tarunru-voice-spin': .87,
  'tarunru-voice-leap': .88, 'tarunru-voice-special': .90,
  'tarunru-voice-emperor-fang': .86, 'tarunru-voice-emperor-cutoff': .89,
  'tarunru-voice-emperor-rage': .90, 'tarunru-voice-emperor-combo': .90,
  'kouper-voice-intro': .87, 'kouper-voice-rush': .85, 'kouper-voice-sweep': .87,
  'kouper-voice-leap': .88, 'kouper-voice-ultimate': .90, 'kouper-voice-defeat': .90,
  'revotenshi-voice-tornado': .87, 'revotenshi-voice-spin': .87, 'revotenshi-voice-beam': .88,
  'revotenshi-voice-barrier': .90, 'revotenshi-voice-clone': .82, 'revotenshi-voice-barrier-break': .90,
  'revotenshi-voice-intro': .90, 'revotenshi-voice-defeat': .90,
  'kouencho-voice-breath': .86, 'kouencho-voice-dive': .86, 'kouencho-voice-spin': .86,
  'kouencho-voice-shot': .86, 'kouencho-voice-ultimate': .90, 'kouencho-voice-recovery': .86,
  'kouencho-voice-intro': .90, 'kouencho-voice-defeat': .90,
  'ganmel-voice-intro': .87, 'ganmel-voice-charge': .84, 'ganmel-voice-jump': .85,
  'ganmel-voice-land': .87, 'ganmel-voice-berserk': .89, 'ganmel-voice-stagger': .82,
  'ganmel-voice-defeat': .87,
  'kogobon-voice-1': .80, 'kogobon-voice-2': .82, 'kogobon-voice-3': .86,
  'sabottenanbon-voice-1': .76, 'sabottenanbon-voice-2': .78, 'sabottenanbon-voice-3': .84,
  'sabottenanbon-voice-4': .78, 'sabottenanbon-voice-5': .83, 'sabottenanbon-voice-6': .75,
  'sabottenanbon-voice-7': .80,
  'wanda-flap': .57, 'wanda-blade': .65, 'wanda-slash': .76, 'wanda-fall': .65,
  'wanda-burst': .74, 'wanda-gravity': .71, 'wanda-wave': .80, 'wanda-beam': .74,
  'wanda-dive': .73, 'wanda-vortex': .67, 'wanda-charge': .75, 'wanda-ultimate': .85,
  'wanda-rage': .80, 'wanda-hit': .68, 'wanda-death': .80,
  'paper-head': .66, 'paper-double': .63, 'paper-slide': .66, 'paper-sweep': .67,
  'paper-leap': .74, 'paper-spin': .72, 'paper-chain': .66, 'paper-stamp': .58,
  'paper-warning': .67, 'paper-pop': .73, 'paper-stick': .61, 'paper-clear': .65,
  'paper-ultimate': .79, 'paper-final': .85, 'paper-rage': .76,
  'mud-step': .55, 'mud-growl': .67, 'mud-roar': .83, 'mud-spit': .63,
  'mud-splash': .70, 'mud-suction': .62, 'mud-warning': .78, 'mud-collapse': .90,
  'wyvern-roar': .77, 'wyvern-freeze': .62, 'wyvern-spiral': .83,
  'wyvern-spread': .78, 'wyvern-blast': .77, 'wyvern-tail': .66,
  'quest-start': .60, 'quest-clear': .72, 'quest-failed': .64,
} as const

export type SoundCue = keyof typeof cues
type Bus = 'bgm' | 'sfx'
type Point = { x: number; z: number }
type Voice = { source: AudioBufferSourceNode; gain: GainNode; pan?: StereoPannerNode; cue: SoundCue }
const recordedVoiceGroup = (cue:SoundCue) => {
  if(cue.startsWith('momimomi-voice-')) return 'momimomi'
  if(cue.startsWith('dokudoku-voice-')) return 'dokudoku'
  if(cue.startsWith('mascute-voice-')) return 'mascute'
  if(cue.startsWith('makua-voice-')) return 'makua'
  if(cue.startsWith('raven-voice-') || cue.startsWith('raven-emperor-voice-')) return 'raven'
  if(cue.startsWith('wraith-voice-')) return 'wraith'
  if(cue.startsWith('galdhand-voice-')) return 'galdhand'
  if(cue.startsWith('dos-pou-voice-boss-')) return 'dos-pou-boss'
  if(cue.startsWith('dos-pou-voice-escort-')) return 'dos-pou-escort'
  if(cue.startsWith('utsu-voice-')) return 'utsumania'
  if(cue.startsWith('tarunru-voice-')) return 'tarunru'
  if(cue.startsWith('kouper-voice-')) return 'kouper'
  if(cue.startsWith('revotenshi-voice-')) return 'revotenshi'
  if(cue.startsWith('kouencho-voice-')) return 'kouencho'
  if(cue.startsWith('ganmel-voice-')) return 'ganmel'
}
export const fullMonsterVoices:readonly SoundCue[]=[
  ...momimomiFullVoices,...kokkoFullVoices,...mascuteFullVoices,...makuaFullVoices,...ravenFullVoices,
  'wraith-voice-intro','wraith-voice-defeat','utsu-voice-intro','utsu-voice-defeat',
  galdhandVoice.intro,galdhandVoice.defeat,pouVoice.intro,pouVoice.defeat,
  'revotenshi-voice-intro','revotenshi-voice-defeat','kouencho-voice-intro','kouencho-voice-defeat',
  'ganmel-voice-intro','ganmel-voice-defeat','kouper-voice-intro','kouper-voice-defeat',
]
const playsInFull = (cue:SoundCue) => fullMonsterVoices.includes(cue)
const isTerminalMonsterVoice = (cue:SoundCue) => playsInFull(cue) && !cue.endsWith('-intro')
const isMonsterVoice = (cue:SoundCue) => cue.includes('-voice-')
const justGuardCue = 'just-guard'
// Fetch the timing-critical guard clip before the bulk sound requests.
const clipNames: readonly SoundCue[] = [justGuardCue, ...(Object.keys(cues) as SoundCue[]).filter(cue=>cue!==justGuardCue&&!recordedVoiceGroup(cue)&&!cue.startsWith('mascute-'))]
const bgmKey = 'shiosai-battle-bgm'
const volumeKey = (bus: Bus) => `shiosai-${bus}-volume`
const base = assetBase + 'audio/'
const defaultTrack = 'shadow-protocol.mp3'
const seriesTracks = { veteran: 'o-sacra-fiamma-loop.m4a' } satisfies Record<NonNullable<MonsterData['series']>,string>

export function battleTrack(monster: Pick<MonsterData,'series'|'bgm'>) {
  return monster.series ? seriesTracks[monster.series] : monster.bgm
}
const maxVoices = 14
const guardResumeWindowMs = 180
const enemyVoiceGain = 2

function initialVolume(bus: Bus, fallback: number) {
  try {
    const raw = localStorage.getItem(volumeKey(bus))
    const value = raw === null ? fallback : Number(raw)
    if (Number.isFinite(value)) return Math.min(100, Math.max(0, value))
  } catch { /* Optional preference. */ }
  return fallback
}

function clipFilename(cue:SoundCue) {
  const group=recordedVoiceGroup(cue)
  return cue+(group==='makua'||group==='momimomi'?'.m4a':group?'.mp3':'.wav')
}

export const soundAssetList=()=>Object.keys(cues).map(id=>({id,path:'audio/sfx/'+clipFilename(id as SoundCue)}))

async function loadClip(cue: SoundCue, timeoutMs=7000) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    for(let attempt=1;attempt<=2;attempt++){
      try{
        const response=await fetch(base+'sfx/'+clipFilename(cue),{signal:controller.signal})
        if(!response.ok)throw Error('HTTP '+response.status)
        return await response.arrayBuffer()
      }catch(error){
        console.warn('Audio request',cue,attempt,error)
        if(controller.signal.aborted)return undefined
      }
    }
  } catch(error){console.warn('Audio load',cue,error);return undefined}
  finally { clearTimeout(timeout) }
}

export class BattleAudio {
  enabled = true
  private readonly levels = { bgm: initialVolume('bgm', 55), sfx: initialVolume('sfx', 75) }
  private context?: AudioContext
  private bgm?: GainNode
  private sfx?: GainNode
  private guardClipFailed = false
  private guardClipRetried = false
  private guardResume?: Promise<void>
  private latestGuardAt = -Infinity
  private track?: HTMLAudioElement
  private trackFile = defaultTrack
  private musicOutput?: MediaElementAudioSourceNode
  private ambiance?: { path: string; buffer: AudioBuffer; volume: number }
  private ambientVoice?: AudioBufferSourceNode
  private readonly ambientCache=new Map<string,Promise<AudioBuffer|undefined>>()
  private ambientWanted?:object
  private pending?: Map<SoundCue, Promise<ArrayBuffer | undefined>>
  private readonly commonDecodes = new Map<SoundCue,Promise<void>>()
  private guardPreparing?: Promise<void>
  private decoding = false
  private readonly buffers = new Map<SoundCue, AudioBuffer>()
  private currentVoices?:Set<SoundCue>
  private readonly voiceDownloads = new Map<SoundCue,Promise<void>>()
  private readonly voices = new Set<Voice>()
  private readonly queuedFinishes = new Map<string, {opening:SoundCue}>()
  private readonly pendingPlayback = new Map<SoundCue, {until:number}>()
  private audioEpoch = 0
  private readonly terminalPlayback = new Map<SoundCue, {requestedAt:number; intensity:number; loading:boolean}>()
  private terminalResume?: Promise<void>
  private readonly recent = new Map<SoundCue, number>()
  private readonly listener = { x: 0, z: 0, yaw: 0 }
  private preparing?: Promise<void>
  private variationSeed = crypto.getRandomValues(new Uint32Array(1))[0] || 1

  constructor() {
    try { this.enabled = localStorage.getItem(bgmKey) !== 'off' } catch { /* Optional preference. */ }
  }

  volume(bus: Bus) { return this.levels[bus] }

  setVolume(bus: Bus, percent: number) {
    if (!Number.isFinite(percent)) return
    this.levels[bus] = Math.round(Math.min(100, Math.max(0, percent)))
    try { localStorage.setItem(volumeKey(bus), String(this.levels[bus])) } catch { /* Optional preference. */ }
    const node = bus === 'bgm' ? this.bgm : this.sfx
    if (node) node.gain.value = this.levels[bus] / 100
    if (bus === 'sfx' && !this.levels.sfx) this.terminalPlayback.clear()
    if (bus === 'bgm' && this.track && !this.musicOutput) this.track.volume = this.levels.bgm / 100
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled
    if (!enabled) this.track?.pause()
    try { localStorage.setItem(bgmKey, enabled ? 'on' : 'off') } catch { /* Optional preference. */ }
  }

  preload() {
    if (this.pending || this.decoding) return
    const packs = new Map<string,Promise<ArrayBuffer>>()
    const bytesFor = (cue:SoundCue) => {
      const entry = sounds[cue]
      if (!entry) return loadClip(cue)
      const [path,start,end] = entry
      let bytes = packs.get(path)
      if (!bytes) {
        bytes = (async () => {
          const cancel = new AbortController()
          const timeout = setTimeout(()=>cancel.abort(),7000)
          try {
            const response = await fetch(assetBase+path,{signal:cancel.signal})
            if (!response.ok) throw new Error('Sound pack unavailable')
            return await response.arrayBuffer()
          } finally { clearTimeout(timeout) }
        })()
        packs.set(path,bytes)
      }
      return bytes.then(data => {
        if (end > data.byteLength) throw new Error('Incomplete sound pack')
        return data.slice(start,end)
      }).catch(()=>loadClip(cue))
    }
    this.pending = new Map(clipNames.map(cue => [cue,bytesFor(cue)]))
  }

  // Call from the Start/Resume gesture so Safari can start the audio graph.
  unlock() {
    if (!this.context) {
      const SafariContext = (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      const Context = window.AudioContext ?? SafariContext
      if (!Context) return
      try {
        const context = new Context()
        const limiter = context.createDynamicsCompressor()
        limiter.threshold.value = -10
        limiter.knee.value = 10
        limiter.ratio.value = 10
        limiter.attack.value = .002
        limiter.release.value = .14
        const safety = context.createGain()
        safety.gain.value = .82
        const ceiling = context.createWaveShaper()
        ceiling.curve = Float32Array.from({ length: 2049 }, (_, step) => {
          const sample = (step - 1024) / 1024
          const level = Math.abs(sample)
          return Math.sign(sample) * (level <= .78 ? level : .78 + .13 * Math.tanh((level - .78) / .13))
        })
        limiter.connect(safety).connect(ceiling).connect(context.destination)
        this.bgm = context.createGain()
        this.sfx = context.createGain()
        this.bgm.gain.value = this.levels.bgm / 100
        this.sfx.gain.value = this.levels.sfx / 100
        this.bgm.connect(limiter)
        this.sfx.connect(limiter)
        this.context = context
      } catch { return }
    }
    if (this.context.state !== 'running') void this.context.resume().catch(() => {})
    if (!this.decoding) {
      this.preload()
      this.decoding = true
      const context = this.context
      const pending = this.pending!
      this.pending = undefined
      const decoding = clipNames.map(async cue => {
        try {
          const bytes = await pending.get(cue)
          if (bytes) this.buffers.set(cue, await context.decodeAudioData(bytes))
          else if (cue === justGuardCue) this.guardClipFailed = true
        } catch {
          if (cue === justGuardCue) this.guardClipFailed = true
          // If one file fails, play the rest and keep combat available.
        }
      })
      clipNames.forEach((cue,i)=>this.commonDecodes.set(cue,decoding[i]))
      this.guardPreparing = decoding[0].then(() => this.retryGuardClip(context))
      this.preparing = Promise.all(decoding).then(() => undefined)
    }
  }

  private prepareVoice(cue:SoundCue,context:AudioContext) {
    if(this.buffers.has(cue)) return
    let pending=this.voiceDownloads.get(cue)
    if(!pending) {
      pending=(async()=>{
        for(let attempt=0;attempt<2;attempt++){
          if(this.currentVoices && !this.currentVoices.has(cue) && (recordedVoiceGroup(cue)||cue.startsWith('mascute-')))return
          try {
            const bytes=await loadClip(cue,attempt===0?5000:2000)
            if(!bytes)continue
            const buffer=await context.decodeAudioData(bytes)
            if(!this.currentVoices || this.currentVoices.has(cue) || (!recordedVoiceGroup(cue)&&!cue.startsWith('mascute-')))
              this.buffers.set(cue,buffer)
            return
          } catch { /* Retry the original clip once, without using a replacement sound. */ }
        }
      })().finally(()=>this.voiceDownloads.delete(cue))
      this.voiceDownloads.set(cue,pending)
    }
    return pending
  }

  limitQuestVoices(cues?:readonly SoundCue[]) {
    this.currentVoices=cues?new Set(cues):undefined
    if(this.currentVoices)for(const cue of this.buffers.keys()){
      if((recordedVoiceGroup(cue)||cue.startsWith('mascute-'))&&!this.currentVoices.has(cue))this.buffers.delete(cue)
    }
  }

  async ready(voiceCues:readonly SoundCue[] = []) {
    const context=this.context
    if(!context || !this.preparing) return
    const voices=voiceCues.map(cue=>{
      const common=this.commonDecodes.get(cue)
      return common ? common.then(()=>this.prepareVoice(cue,context)) : this.prepareVoice(cue,context)
    })
    let timer = 0
    try {
      // A slow or offline connection should never hold the quest on the loading screen.
      await Promise.race([Promise.all([this.preparing,...voices]), new Promise<void>(resolve => { timer = window.setTimeout(resolve, 2500) })])
    } finally { window.clearTimeout(timer) }
    // Wait for the bounded downloads of opening recordings. Delayed defeat clips can finish loading during combat.
    await Promise.all([this.guardPreparing, ...voices.filter((_, index) => (playsInFull(voiceCues[index]) && !isTerminalMonsterVoice(voiceCues[index])) || voiceCues[index]==='kouencho-voice-shot')])
  }

  setListener(point: Point, yaw: number) {
    this.listener.x = point.x
    this.listener.z = point.z
    this.listener.yaw = yaw
  }

  private recoverPlayback(cue:SoundCue,context:AudioContext,at:Point|undefined,intensity:number) {
    if(context.state==='closed'||this.pendingPlayback.has(cue))return
    const epoch=this.audioEpoch
    const position=at?{x:at.x,z:at.z}:undefined
    const request={until:performance.now()+(playsInFull(cue)?1000:isMonsterVoice(cue)?400:180)}
    this.pendingPlayback.set(cue,request)
    // The live combat event can request its exact clip even if a quest omitted it from preloading.
    if(recordedVoiceGroup(cue)||cue.startsWith('mascute-'))this.currentVoices?.add(cue)
    const clipReady=this.buffers.has(cue)?undefined:this.prepareVoice(cue,context)
    const resume=context.state==='running'?undefined:context.resume()
    void Promise.all([clipReady,resume]).then(()=>{
      if(this.audioEpoch!==epoch||performance.now()>request.until||context.state!=='running'||!this.buffers.has(cue))return
      this.pendingPlayback.delete(cue)
      this.play(cue,position,intensity)
    }).catch(()=>{}).finally(()=>{
      if(this.pendingPlayback.get(cue)===request)this.pendingPlayback.delete(cue)
    })
    window.setTimeout(()=>{
      if(this.pendingPlayback.get(cue)===request)this.pendingPlayback.delete(cue)
    },Math.max(0,request.until-performance.now()))
  }

  private deferTerminalVoice(cue:SoundCue,intensity:number) {
    if(!this.terminalPlayback.has(cue))
      this.terminalPlayback.set(cue,{requestedAt:performance.now(),intensity,loading:false})
    this.flushTerminalVoices()
  }

  private flushTerminalVoices() {
    const context=this.context
    if(!context||context.state==='closed'||!this.levels.sfx||document.hidden)return
    for(const [cue,pending] of this.terminalPlayback) {
      if(!this.buffers.has(cue)) {
        if(pending.loading)continue
        pending.loading=true
        this.currentVoices?.add(cue)
        void Promise.resolve(this.prepareVoice(cue,context)).then(()=>{
          if(this.terminalPlayback.get(cue)!==pending)return
          if(!this.buffers.has(cue))this.terminalPlayback.delete(cue)
          else this.flushTerminalVoices()
        })
      } else if(context.state==='running') {
        this.terminalPlayback.delete(cue)
        this.play(cue,undefined,pending.intensity)
      }
    }
    if(this.terminalPlayback.size&&context.state!=='running'&&!this.terminalResume) {
      this.terminalResume=context.resume().then(()=>{
        if(context.state==='running')this.flushTerminalVoices()
      }).catch(()=>{}).finally(()=>{this.terminalResume=undefined})
    }
  }

  resumeEffects() {
    this.unlock()
    this.flushTerminalVoices()
  }

  hasUnfinishedMonsterVoice() {
    this.flushTerminalVoices()
    if(!this.levels.sfx)return false
    if(this.context?.state==='running' && fullMonsterVoices.some(cue=>this.isPlaying(cue)))return true
    if(this.context?.state==='running' && this.queuedFinishes.size>0)return true
    const now=performance.now()
    // A finishing line is not a short combat cue. Wait for its original recording,
    // while leaving the result screen reachable if the device never unlocks audio.
    return [...this.terminalPlayback.values()].some(pending=>now-pending.requestedAt<8000)
      || fullMonsterVoices.some(cue=>(this.pendingPlayback.get(cue)?.until??0)>now)
  }

  play(cue: SoundCue, at?: Point, intensity = 1) {
    const context = this.context
    const buffer = this.buffers.get(cue)
    if (!context || !this.levels.sfx) return
    const terminal=isTerminalMonsterVoice(cue)
    if(terminal) {
      if(this.isPlaying(cue))return
      if(document.hidden || context.state!=='running' || !buffer) {
        this.deferTerminalVoice(cue,intensity)
        return
      }
      // The full recording stays clear at the camera even on a long-range finishing hit.
      this.terminalPlayback.delete(cue)
      at=undefined
    } else if(document.hidden) return
    if (cue === justGuardCue) {
      this.playJustGuard(context, buffer)
      return
    }
    if (context.state !== 'running' || !buffer) {
      this.recoverPlayback(cue,context,at,intensity)
      return
    }
    const now = context.currentTime
    const interval = cue === 'crystal' || cue === 'thorn-explode' ? .095 : .039
    if (now - (this.recent.get(cue) ?? -Infinity) < interval) return
    const group=recordedVoiceGroup(cue)
    // A fast kill can occur during the opening. Keep both original recordings in order.
    if(group && playsInFull(cue) && !cue.endsWith('-intro')) {
      const opening=[...this.voices].find(voice=>recordedVoiceGroup(voice.cue)===group && voice.cue.endsWith('-intro'))
      if(opening) {
        const queued={opening:opening.cue}
        this.queuedFinishes.set(group,queued)
        const position=at?{x:at.x,z:at.z}:undefined
        opening.source.addEventListener('ended',()=>{
          if(this.queuedFinishes.get(group)!==queued) return
          this.queuedFinishes.delete(group)
          this.play(cue,position,intensity)
        },{once:true})
        return
      }
    }
    if(group && !playsInFull(cue) && [...this.voices].some(voice=>recordedVoiceGroup(voice.cue)===group &&
      playsInFull(voice.cue) && group!=='kouper' && group!=='ganmel' && group!=='kouencho' && group!=='revotenshi')) return
    if(group==='mascute'&&!playsInFull(cue)&&[...this.voices].some(voice=>recordedVoiceGroup(voice.cue)===group
      &&mascuteVoicePriority(voice.cue)>mascuteVoicePriority(cue)))return
    if(group) for(const voice of this.voices) {
      if(recordedVoiceGroup(voice.cue)===group && !playsInFull(voice.cue)) this.fade(voice,now)
    }
    if (this.voices.size >= maxVoices) {
      const active=[...this.voices]
      const oldest=active.find(voice=>voice.cue!==justGuardCue&&!isMonsterVoice(voice.cue))
        ??(isMonsterVoice(cue)?active.find(voice=>voice.cue!==justGuardCue&&!playsInFull(voice.cue)):undefined)
      if (oldest) this.fade(oldest, now)
      else if(!playsInFull(cue))return
    }
    this.recent.set(cue, now)

    const source = context.createBufferSource()
    source.buffer = buffer
    const isEnemyVoice = isMonsterVoice(cue)
    source.playbackRate.value = isEnemyVoice ? 1 : .954 + this.variation() * .093
    const gain = context.createGain()
    const { x, z, yaw } = this.listener
    const dx = (at?.x ?? x) - x, dz = (at?.z ?? z) - z
    const distance = Math.hypot(dx, dz)
    const falloff = 1 / (1 + .065 * Math.max(0, distance - 1.7))
    const cueGain = cues[cue] * (isEnemyVoice ? enemyVoiceGain : 1)
    gain.gain.value = cueGain * falloff * intensity * (.90 + this.variation() * .15)
    const voice: Voice = { source, gain, cue }
    source.connect(gain)
    if (distance > .2 && typeof context.createStereoPanner === 'function') {
      voice.pan = context.createStereoPanner()
      voice.pan.pan.value = (dz * Math.sin(yaw) - dx * Math.cos(yaw)) / (distance + 2.2) * .66
      gain.connect(voice.pan).connect(this.sfx!)
    } else gain.connect(this.sfx!)
    this.voices.add(voice)
    source.onended = () => {
      this.voices.delete(voice)
      source.disconnect()
      gain.disconnect()
      voice.pan?.disconnect()
    }
    source.start()
  }

  private playJustGuard(context: AudioContext, clip?: AudioBuffer) {
    if (context.state === 'closed' || !this.levels.sfx || document.hidden) return
    if (context.state !== 'running') {
      // Mobile audio can be temporarily interrupted. Only recover a fresh success;
      // never play a queued sound from before a pause, retry, or screen transition.
      this.latestGuardAt = performance.now()
      if (!this.guardResume) {
        this.guardResume = context.resume().then(() => {
          const age = performance.now() - this.latestGuardAt
          if (context.state === 'running' && age <= guardResumeWindowMs)
            this.playJustGuard(context, this.buffers.get(justGuardCue))
        }).catch(() => {}).finally(() => {
          this.guardResume = undefined
          this.latestGuardAt = -Infinity
        })
      }
      return
    }

    if (!clip) {
      this.retryGuardClip(context)
      return
    }
    const now = context.currentTime
    if (now - (this.recent.get(justGuardCue) ?? -Infinity) < .039) return
    this.recent.set(justGuardCue, now)
    for (const voice of this.voices) if (voice.cue === justGuardCue) this.fade(voice, now)
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = clip
    gain.gain.value = cues[justGuardCue]
    // No random detune, positional falloff, or general SFX voice eviction.
    source.connect(gain).connect(this.sfx!)
    const voice = { source, gain, cue: justGuardCue } satisfies Voice
    this.voices.add(voice)
    source.onended = () => {
      this.voices.delete(voice)
      source.disconnect()
      gain.disconnect()
    }
    source.start()
  }

  private retryGuardClip(context: AudioContext) {
    if (!this.guardClipFailed || this.guardClipRetried) return
    this.guardClipRetried = true
    return loadClip(justGuardCue).then(async bytes => {
      if (bytes && context.state !== 'closed')
        this.buffers.set(justGuardCue, await context.decodeAudioData(bytes))
    }).catch(() => {})
  }

  private variation() {
    let value = this.variationSeed
    value ^= value << 13
    value ^= value >>> 17
    value ^= value << 5
    this.variationSeed = value >>> 0
    return this.variationSeed / 4294967296
  }

  private fade(voice: Voice, now: number) {
    voice.gain.gain.setTargetAtTime(0, now, .007)
    voice.source.stop(now + .036)
    this.voices.delete(voice)
  }

  isPlaying(cue: SoundCue) {
    for (const voice of this.voices) if (voice.cue === cue) return true
    return false
  }

  stopEffects(...keep:(SoundCue|undefined)[]) {
    for(const [group,queued] of this.queuedFinishes)if(!keep.includes(queued.opening))this.queuedFinishes.delete(group)
    this.audioEpoch++
    this.pendingPlayback.clear()
    for(const cue of this.terminalPlayback.keys())if(!keep.includes(cue))this.terminalPlayback.delete(cue)
    if (this.context) for (const voice of this.voices) {
      if(!keep.includes(voice.cue)) this.fade(voice, this.context.currentTime)
    }
    this.recent.clear()
    this.latestGuardAt = -Infinity
  }

  start(trackFile = defaultTrack) {
    if (this.track) {
      // Reuse the unlocked media element and its existing connection to the BGM gain.
      if (trackFile === this.trackFile) this.track.currentTime = 0
      else this.track.src = base + trackFile
    }
    this.trackFile = trackFile
    this.resume()
  }

  async prepareAmbiance(setting?: { path: string; volume: number }) {
    const request={}
    this.ambientWanted=request
    if(this.ambiance?.path===setting?.path&&this.ambiance?.volume===setting?.volume)return
    this.ambiance=undefined
    const context=this.context
    if(!setting||!context)return
    const key=setting.path
    let pending=this.ambientCache.get(key)
    if(pending)this.ambientCache.delete(key)
    else {
      pending=(async()=>{
        const controller=new AbortController()
        const timeout=setTimeout(()=>controller.abort(),3000)
        try{
          const response=await fetch(assetBase+key,{signal:controller.signal})
          if(response.ok)return await context.decodeAudioData(await response.arrayBuffer())
        }catch{ /* Keep the area playable without an ambient loop. */ }
        finally{clearTimeout(timeout)}
        return undefined
      })()
    }
    this.ambientCache.set(key,pending)
    while(this.ambientCache.size>2){
      const oldest=this.ambientCache.keys().next().value
      if(oldest===undefined)break
      this.ambientCache.delete(oldest)
    }
    const buffer=await pending
    if(!buffer&&this.ambientCache.get(key)===pending)this.ambientCache.delete(key)
    if(buffer&&this.ambientWanted===request)this.ambiance={...setting,buffer}
  }

  private resumeAmbiance() {
    const context = this.context, ambiance = this.ambiance
    if (!context || !ambiance || this.ambientVoice) return
    const voice = context.createBufferSource()
    const gain = context.createGain()
    voice.buffer = ambiance.buffer
    voice.loop = true
    gain.gain.value = ambiance.volume
    voice.connect(gain).connect(this.sfx!)
    voice.onended = () => { voice.disconnect(); gain.disconnect() }
    this.ambientVoice = voice
    voice.start()
  }

  resume() {
    this.resumeEffects()
    if (document.hidden) return
    this.resumeAmbiance()
    if (!this.enabled) return
    if (!this.track) {
      this.track = new Audio(base + this.trackFile)
      this.track.loop = true
    }
    if (this.context && !this.musicOutput) {
      try {
        this.musicOutput = this.context.createMediaElementSource(this.track)
        this.musicOutput.connect(this.bgm!)
        this.track.volume = 1
      } catch { /* Retain native playback if routing is unavailable. */ }
    }
    if (!this.musicOutput) this.track.volume = this.levels.bgm / 100
    if (this.track.paused) void this.track.play().catch(() => {})
  }

  pauseMusic() {
    this.track?.pause()
    this.ambientVoice?.stop()
    this.ambientVoice = undefined
  }
}
