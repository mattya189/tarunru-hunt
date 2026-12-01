const key='megane-hunt-veteran-revotenshi-v1'

type ExtraProgress={misses:number; result?:'victory'; offer?:string}

function read():ExtraProgress {
  const saved=localStorage.getItem(key)
  let value
  try { value=JSON.parse(saved??'{}')??{} } catch { value={} }
  const misses=Number.isSafeInteger(value.misses)?Math.min(3,Math.max(0,value.misses)):0
  const result=value.result==='victory'?'victory':undefined
  const offer=typeof value.offer==='string'?value.offer:undefined
  return {misses,result,offer}
}

export function extraQuestWon() {
  try { return read().result==='victory' } catch { return false }
}

export function rollExtraQuest(random=Math.random) {
  try {
    const progress=read()
    if(random()<(2+progress.misses)/5) {
      const offer=crypto.randomUUID()
      localStorage.setItem(key,JSON.stringify({...progress,offer}))
      return offer
    }
    localStorage.setItem(key,JSON.stringify({misses:progress.misses+1,result:progress.result}))
  } catch { /* Each appearance can only be offered with a writable save. */ }
}

export async function acceptExtraQuest(offer:string) {
  const consume=()=>{
    try {
      const progress=read()
      if(!offer || progress.offer!==offer) return false
      localStorage.setItem(key,JSON.stringify({misses:0,result:progress.result}))
      return true
    } catch { return false }
  }
  return navigator.locks?navigator.locks.request(key,consume):consume()
}

export function rewardExtraQuest() {
  try {
    localStorage.setItem(key,JSON.stringify({misses:0,result:'victory'}))
    return true
  } catch { return false }
}
