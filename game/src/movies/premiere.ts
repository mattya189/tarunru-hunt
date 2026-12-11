import { assetBase } from '../content/asset-url'
import { mr4Dokudoku } from '../dokudoku/config'
import { mr4Mascute } from '../mascute/config'
import { mr4Makua } from '../makua/config'
import { momimomi, mr4Momimomi } from '../momimomi/config'
import { darkFlareWon } from '../hunter-skins'

type Premiere = { id:string; title:string; icon:string; bossIds?:readonly string[]; note:string; hiddenUntilDarkFlare?:true }
export const premieres:readonly Premiere[]=[
  {id:'momimomi-g',title:momimomi.name,icon:momimomi.id,bossIds:[momimomi.id,mr4Momimomi.id],note:'登場ムービー · 音声あり'},
  {id:'dokudoku-kokko',title:mr4Dokudoku.name,icon:'dokudoku-kokko',bossIds:[mr4Dokudoku.id],note:'登場ムービー · 音声あり'},
  {id:'mascute',title:mr4Mascute.name,icon:'mascute',bossIds:[mr4Mascute.id],note:'登場ムービー · 音声あり'},
  {id:'makua-penguin',title:mr4Makua.name,icon:'makua_penguin',bossIds:[mr4Makua.id],note:'登場ムービー · 音声あり'},
  {id:'raven',title:'テラキュラーレイヴン',icon:'terracular-raven',bossIds:['terracular-raven'],note:'登場ムービー · 音声あり'},
  {id:'ochimegane',title:'オチメガネ',icon:'wraith',bossIds:['wraith','earth-wraith'],note:'登場ムービー · 音声あり'},
  {id:'galdhand',title:'ガルドハンド',icon:'galdhand',bossIds:['galdhand','earth-galdhand'],note:'登場ムービー · 音声あり'},
  {id:'dos-pou',title:'ドスπ・na・ポウ',icon:'dos-pou',bossIds:['dos-pou','earth-dos-pou'],note:'登場ムービー · 音声あり'},
  {id:'utsumania',title:'ウツマニア',icon:'utsumania',bossIds:['utsumania','earth-utsumania'],note:'登場ムービー · 音声あり'},
  {id:'tarunru-variant',title:'タルンルソルク亜種',icon:'tarunru-variant',bossIds:['tarunru-variant','earth-tarunru-variant'],note:'登場ムービー · 音声あり'},
  {id:'dark-flare-demo',title:'闇堕ちフレア',icon:'dark-flare',note:'戦闘デモ · 進行を短縮',hiddenUntilDarkFlare:true},
  {id:'abunai-kikai',title:'危ない機械',icon:'dos-pou',note:'地球侵略編 · 討伐ムービー'},
  {id:'ochita-megane',title:'落ちたメガネ',icon:'wraith',note:'地球侵略編 · 討伐ムービー'},
]
export const publicPremieres=()=>premieres.filter(movie=>!movie.hiddenUntilDarkFlare||darkFlareWon())
export const premiereForBoss=(id:string)=>premieres.find(movie=>movie.bossIds?.includes(id))
export const premiereUrl=(id:string)=>assetBase+'movies/premiere/'+id+'.mp4'

export class PremierePlayer {
  private close?: () => void
  private play: () => Promise<void>=async()=>{}
  private wasPlaying=false
  constructor(private readonly overlay:HTMLElement,private readonly video:HTMLVideoElement,
    private readonly closeButton:HTMLButtonElement,
    private readonly playButton:HTMLButtonElement,private readonly status:HTMLElement) {
    closeButton.addEventListener('click',()=>this.finish())
    playButton.addEventListener('click',()=>void this.play())
  }
  prepare(movie?:Premiere){
    if(this.close)return
    const url=movie && premiereUrl(movie.id)
    const video=this.video
    if(video.getAttribute('src')===(url??null))return
    if(url){
      video.preload='auto'
      video.src=url
    }else{
      video.removeAttribute('src')
      video.load()
    }
  }
  prime(movie:Premiere){
    this.prepare(movie)
    // Unlock this media element on the departure tap for iOS.
    void this.video.play().catch(()=>{})
    this.video.pause()
  }
  waitForStart():Promise<boolean>{
    const video=this.video
    let retried=false
    if(video.readyState>=HTMLMediaElement.HAVE_FUTURE_DATA)return Promise.resolve(true)
    return new Promise(resolve=>{
      const events=new AbortController()
      const skip=document.createElement('button')
      skip.className='secondary'
      skip.textContent='動画を待たずに出撃'
      document.querySelector('#panel')?.append(skip)
      const done=(ready:boolean)=>{
        skip.remove()
        events.abort()
        window.clearTimeout(timeout)
        resolve(ready)
      }
      const timeout=window.setTimeout(()=>done(false),3500)
      skip.addEventListener('click',()=>done(false),{signal:events.signal})
      video.addEventListener('canplay',()=>done(true),{signal:events.signal})
      const retry=()=>{
        console.warn('Premiere preload',video.currentSrc,video.error?.code)
        if(retried){done(false);return}
        retried=true
        video.load()
      }
      video.addEventListener('error',retry,{signal:events.signal})
      if(video.error)retry()
    })
  }
  finish(){this.close?.()}
  suspend(){
    if(!this.close)return
    this.wasPlaying=this.wasPlaying||!this.video.paused
    this.video.pause()
  }
  resume(){
    if(!this.close||!this.wasPlaying)return
    this.wasPlaying=false
    void this.play()
  }
  show(movie:Premiere,gallery:boolean,volume:number){
    this.finish()
    const v=this.video
    this.overlay.setAttribute('aria-label',movie.title)
    this.closeButton.textContent=gallery?'一覧に戻る':'スキップ'
    this.status.textContent=''
    this.playButton.hidden=true
    this.overlay.hidden=false
    v.controls=gallery
    v.muted=volume===0
    v.volume=volume/100
    v.setAttribute('aria-label',movie.title)
    return new Promise<void>(resolve=>{
      const events=new AbortController(),opts={signal:events.signal}
      const timeout=window.setTimeout(()=>{if(!gallery&&v.readyState<1)this.finish()},8000)
      this.close=()=>{
        this.close=undefined
        this.wasPlaying=false
        events.abort()
        window.clearTimeout(timeout)
        v.pause()
        v.removeAttribute('src')
        v.load()
        this.overlay.hidden=true
        resolve()
      }
      this.play=async()=>{
        try{await v.play();if(!events.signal.aborted)this.playButton.hidden=true}
        catch {if(!events.signal.aborted&&v.error===null)this.playButton.hidden=false}
      }
      v.addEventListener('playing',()=>{this.playButton.hidden=true},opts)
      v.addEventListener('ended',()=>{if(!gallery)this.finish()},opts)
      let retried=false
      v.addEventListener('error',()=>{
        console.warn('Premiere playback',movie.id,v.error?.code)
        if(!retried){
          retried=true
          v.load()
          void this.play()
          return
        }
        this.status.textContent='ムービーを読み込めなかった。'
        this.playButton.hidden=true
        if(!gallery)this.finish()
      },opts)
      const url=premiereUrl(movie.id)
      if(v.getAttribute('src')!==url)v.src=url
      this.closeButton.focus({preventScroll:true})
      void this.play()
    })
  }
}
