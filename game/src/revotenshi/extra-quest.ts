const key='megane-hunt-veteran-revotenshi-v1'

type ExtraProgress={misses:number; result?:'attempted'|'victory'}

function read():ExtraProgress {
  const saved=localStorage.getItem(key)
  let value
  try { value=JSON.parse(saved??'{}')??{} } catch { value={} }
  const misses=Number.isSafeInteger(value.misses)?Math.min(3,Math.max(0,value.misses)):0
  const result=value.result==='attempted'||value.result==='victory'?value.result:undefined
  return {misses,result}
}

export function extraQuestWon() {
  try { return read().result==='victory' } catch { return false }
}

export function rollExtraQuest(random=Math.random) {
  try {
    const progress=read()
    if(progress.result) return false
    if(random()<(2+progress.misses)/5) return true
    localStorage.setItem(key,JSON.stringify({misses:progress.misses+1}))
  } catch { /* A one-attempt hunt requires a writable save. */ }
  return false
}

export async function acceptExtraQuest() {
  const consume=()=>{
    try {
      const progress=read()
      if(progress.result) return false
      localStorage.setItem(key,JSON.stringify({...progress,result:'attempted'}))
      return true
    } catch { return false }
  }
  return navigator.locks?navigator.locks.request(key,consume):consume()
}

export function rewardExtraQuest() {
  try {
    localStorage.setItem(key,JSON.stringify({...read(),result:'victory'}))
    return true
  } catch { return false }
}
