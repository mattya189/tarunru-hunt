type Status = 'ready' | 'running' | 'paused' | 'cleared' | 'failed'
/** Monotonic milliseconds. Call update once per frame and before accepting victory.
 * Separate hold handles allow overlapping cinematics to finish in any order. */
export class QuestTimer {
  private state: Status = 'ready'
  private remaining: number
  private last = 0
  private activeMs=0
  private readonly holds = new Set<symbol>()
  private readonly now: () => number

  constructor(limitSeconds: number, now: () => number = () => performance.now()) {
    if (!Number.isInteger(limitSeconds) || limitSeconds < 60 || limitSeconds > 300) throw new RangeError('Invalid time limit')
    this.remaining = limitSeconds * 1000
    this.now = now
  }

  start() {
    if (this.state === 'ready') {
      this.last = this.now()
      this.state = this.holds.size ? 'paused' : 'running'
    }
    return this.update()
  }

  update() {
    if (this.state === 'running') {
      const next = Math.max(this.last,this.now())
      const delta=next-this.last
      this.activeMs+=Math.min(delta,this.remaining)
      this.remaining = Math.max(0, this.remaining - delta)
      this.last = next
      if (this.remaining === 0) this.state = 'failed'
    }
    return { status:this.state, remainingMs:this.remaining, reason:this.state === 'failed' ? 'timeout' as const : null }
  }

  /** Normal active combat time; never derive collapse progress from a modified countdown. */
  normalElapsedSeconds(){this.update();return this.activeMs/1000}

  pause() {
    this.update()
    if (this.state === 'failed' || this.state === 'cleared') return () => {}
    const token = Symbol()
    this.holds.add(token)
    if (this.state === 'running') this.state = 'paused'
    return () => {
      if (!this.holds.delete(token) || this.holds.size || this.state !== 'paused') return
      this.last = this.now()
      this.state = 'running'
    }
  }

  clear() {
    if (this.update().status === 'running') this.state = 'cleared'
    return this.update()
  }
}
