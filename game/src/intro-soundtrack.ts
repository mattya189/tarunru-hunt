import { assetBase } from './content/asset-url'
type Playback = 'waiting' | 'playing' | 'blocked' | 'fallback'

export class IntroSoundtrack {
  private readonly media: HTMLAudioElement
  private visible = false
  private stopped = false
  private attempt = 0
  private timer?: number
  playback: Playback = 'waiting'

  constructor(file: string, volume: number) {
    const media = this.media = new Audio(assetBase + 'audio/cutscenes/' + file)
    media.preload = 'auto'
    media.volume = volume / 100
    media.addEventListener('error', () => this.fallback(), {once:true})
    // Prime the same element in the Deploy gesture without leaking audio behind loading.
    media.muted = true
    void media.play().then(() => {
      if (!this.visible && !this.stopped) {
        media.pause()
        media.currentTime = 0
      }
    }, () => {})
  }

  get time() { return this.media.currentTime }
  get ended() { return this.media.ended }
  get needsGesture() { return this.playback === 'blocked' || (this.playback === 'playing' && this.media.paused && !this.media.ended) }

  play() {
    if (this.stopped || this.playback === 'fallback' || this.media.ended) return
    if (!this.visible) {
      // A slow media start may still be pending when the scene becomes visible.
      this.media.pause()
      this.media.currentTime = 0
      this.media.muted = false
      this.visible = true
    }
    this.playback = 'waiting'
    const attempt = ++this.attempt
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.fallback(), 4000)
    void this.media.play().then(() => {
      if (this.attempt !== attempt) return
      window.clearTimeout(this.timer)
      this.playback = 'playing'
    }, (error: unknown) => {
      if (this.attempt !== attempt) return
      window.clearTimeout(this.timer)
      if (error instanceof DOMException && error.name === 'NotAllowedError') this.playback = 'blocked'
      else this.fallback()
    })
  }

  pause() {
    ++this.attempt
    window.clearTimeout(this.timer)
    this.media.pause()
  }

  stop() {
    this.stopped = true
    this.pause()
  }

  private fallback() {
    this.pause()
    this.playback = 'fallback'
  }
}
