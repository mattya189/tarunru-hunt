import { darkFlareWon } from '../hunter-skins'

type Premiere = { id:string; title:string; icon:string; bossIds?:readonly string[]; note:string; hiddenUntilDarkFlare?:true }
export const premieres:readonly Premiere[]=[
  {id:'ochimegane',title:'オチメガネ',icon:'wraith',bossIds:['wraith','earth-wraith'],note:'登場ムービー · 音声あり'},
  {id:'galdhand',title:'ガルドハンド',icon:'galdhand',bossIds:['galdhand','earth-galdhand'],note:'登場ムービー · 音声あり'},
  {id:'dos-pou',title:'ドスπ・na・ポウ',icon:'dos-pou',bossIds:['dos-pou','earth-dos-pou'],note:'登場ムービー · 音声あり'},
  {id:'utsumania',title:'ウツマニア',icon:'utsumania',bossIds:['utsumania','earth-utsumania'],note:'登場ムービー · 音声あり'},
  {id:'tarunru-variant',title:'タルンルソルク亜種',icon:'tarunru-variant',bossIds:['tarunru-variant','earth-tarunru-variant'],note:'登場ムービー · 音声あり'},
  {id:'dark-flare-demo',title:'闇堕ちフレア',icon:'dark-flare',note:'戦闘デモ · 進行を短縮',hiddenUntilDarkFlare:true},
  {id:'naganotama-demo',title:'長野玉 vs ガンベル',icon:'ganmel',note:'開発時の実戦デモ · 音声なし'},
  {id:'sniper-demo',title:'スナイパー vs ガンベル',icon:'ganmel',note:'初期の実戦デモ · 音声なし'},
  {id:'sniper-manual-reload',title:'スナイパー · 手動装填',icon:'ganmel',note:'開発時の実戦デモ · 音声なし'},
  {id:'sniper-brace-vs-ganmel',title:'スナイパー · 最大溜めの構え',icon:'ganmel',note:'開発時の実戦デモ · 音声なし'},
  {id:'sniper-kawaii-wrestling',title:'スナイパー · かわいいプロレス',icon:'tarunru',note:'開発時の実戦デモ · 音声なし'},
  {id:'sniper-revotenshi',title:'スナイパー vs レボテンシ',icon:'revotenshi',note:'開発時の実戦デモ · 音声なし'},
  {id:'abunai-kikai',title:'危ない機械',icon:'dos-pou',note:'地球侵略編 · 討伐ムービー'},
  {id:'ochita-megane',title:'落ちたメガネ',icon:'wraith',note:'地球侵略編 · 討伐ムービー'},
]
export const publicPremieres=()=>premieres.filter(movie=>!movie.hiddenUntilDarkFlare||darkFlareWon())
export const premiereForBoss=(id:string)=>premieres.find(movie=>movie.bossIds?.includes(id))
export const premiereUrl=(id:string)=>import.meta.env.BASE_URL+'movies/premiere/'+id+'.mp4'

export class PremierePlayer {
  private close?: () => void
  private play: () => Promise<void>=async()=>{}
  private wasPlaying=false
  constructor(private readonly overlay:HTMLElement,private readonly video:HTMLVideoElement,
    private readonly title:HTMLElement,private readonly closeButton:HTMLButtonElement,
    private readonly playButton:HTMLButtonElement,private readonly status:HTMLElement) {
    closeButton.addEventListener('click',()=>this.finish())
    playButton.addEventListener('click',()=>void this.play())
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
    this.title.textContent=movie.title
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
      v.addEventListener('error',()=>{
        this.status.textContent='ムービーを読み込めなかった。'
        this.playButton.hidden=true
        if(!gallery)this.finish()
      },opts)
      v.src=premiereUrl(movie.id)
      this.closeButton.focus({preventScroll:true})
      void this.play()
    })
  }
}
