import { MOBILE_LIMITS, type Cleanup, type ResourceCounts, type ResourceKind, type ResourceScope } from './types'

const kinds = Object.keys(MOBILE_LIMITS) as ResourceKind[]
const empty = () => ({ attack: 0, clone: 0, particle: 0, hazard: 0 })

export function createResourceBudget(overrides: ResourceCounts = {}) {
  const limits = { ...MOBILE_LIMITS, ...overrides }
  for (const [kind, n] of Object.entries(limits)) {
    if (!kinds.includes(kind as ResourceKind) || !Number.isSafeInteger(n) || n < 0) {
      throw new RangeError('Invalid anomaly resource limit: ' + kind)
    }
  }
  Object.freeze(limits)
  const used = empty()

  function openScope() {
    let closed = false
    const cleanups = new Set<Cleanup>()

    function track(cleanup: Cleanup): Cleanup {
      let released = false
      const release = () => {
        if (released) return
        released = true
        cleanups.delete(release)
        cleanup()
      }
      if (closed) release()
      else cleanups.add(release)
      return release
    }

    const scope: ResourceScope = Object.freeze({
      spawn(counts: ResourceCounts, setup: () => Cleanup) {
        if (closed) return
        const entries = Object.entries(counts) as [ResourceKind, number][]
        if (!entries.length || entries.some(([kind, n]) => !kinds.includes(kind) || !Number.isSafeInteger(n) || n < 1)) {
          throw new RangeError('Invalid anomaly resource reservation')
        }
        if (entries.some(([kind, n]) => n > limits[kind] - used[kind])) return
        for (const [kind, n] of entries) used[kind] += n
        const refund = () => { for (const [kind, n] of entries) used[kind] -= n }
        let release: Cleanup
        try {
          release = setup()
          if (typeof release !== 'function') throw new TypeError('Resource factory must return cleanup')
        } catch (error) {
          refund()
          throw error
        }
        return track(() => { try { release() } finally { refund() } })
      },
      own(cleanup: Cleanup) {
        if (typeof cleanup !== 'function') throw new TypeError('Expected cleanup')
        track(cleanup)
      },
    })

    function close(): unknown[] {
      closed = true
      const errors: unknown[] = []
      // LIFO releases dependent resources before the state they were created from.
      for (const release of Array.from(cleanups).reverse()) {
        try { release() } catch (error) { errors.push(error) }
      }
      return errors
    }
    return { scope, close }
  }

  return { limits, usage: () => ({ ...used }), openScope }
}
export type ResourceBudget = ReturnType<typeof createResourceBudget>
