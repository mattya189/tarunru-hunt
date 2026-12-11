const endpoint='https://rncgojznjoreexjcpgwq.supabase.co/rest/v1/rpc/hunt_'
// This publishable key grants access only to public ranking and player-count RPCs.
const apiKey='sb_publishable_DFU6z0RkXapoX8w_K_UnaQ_dPIDQTze'
export const offlineHunt=import.meta.env?.VITE_OFFLINE_HUNT==='1' || import.meta.env?.MODE==='combo-trial' ||
  !!import.meta.env?.DEV && typeof location!=='undefined' && new URLSearchParams(location.search).has('test')
const playerKey='shiosai-ranking-player'
let player:string|undefined

export const rankedHunters = ['greatsword','flare','reaper','mimic','prankster','sniper','naganotama','tachi'] as const
export const playableHunters = rankedHunters
export type RankedHunterId = typeof rankedHunters[number]
export type HunterId = string

export type RankingEra = 'current' | 'legacy'
const rankingOperation=(operation:string,era:RankingEra='current') =>
  era==='current'?'v2_'+operation:operation

export interface RankingEntry {nickname:string; time_ms:number}
export interface RankingRun {boss:string; hunter:HunterId; player:string; ticket:string}
export interface RankingSave {time_ms:number; personal_best:boolean}

async function rpc<T>(operation:string, body:Record<string,string|null>):Promise<T> {
  if(import.meta.env.MODE==='sword-test') {
    if(/^(?:v2_)?(?:list_scores|monster_player_counts)$/.test(operation)) return [] as T
    throw new Error('テスト版では全国記録を送信しません')
  }
  if(offlineHunt) throw new Error('テスト戦闘ではランキングを使用できません')
  if(import.meta.env?.VITE_MIMIC_TRIAL==='1')throw new Error('テスト版ではランキングはオフラインです')
  if(import.meta.env.MODE==='prankster-test') throw new Error('テスト環境ではランキング通信を停止しています')
  if(import.meta.env?.VITE_SNIPER_TRIAL==='1')throw new Error('試遊版はローカル記録のみ対応')
  if(import.meta.env.MODE==='tama-test')throw new Error('ローカル検証中')
  if(import.meta.env?.VITE_TACHI_TRIAL==='1')throw new Error('ローカル試遊版')
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),5000)
  try {
    const response=await fetch(endpoint+operation,{
      method:'POST', headers:{apikey:apiKey,'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:controller.signal,
    })
    if(!response.ok) throw new Error('Ranking request failed')
    return await response.json() as T
  } finally { clearTimeout(timeout) }
}

function existingPlayer() {
  if(player) return player
  try {
    const saved=localStorage.getItem(playerKey)
    if(saved && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(saved)) return saved
  } catch { /* Private storage may be blocked. */ }
}

export async function monsterPlayerCounts(era:RankingEra='current') {
  if(offlineHunt) return new Map<string,number>()
  const rows=await rpc<{boss:string;player_count:number}[]>(rankingOperation('monster_player_counts',era),{p_player:existingPlayer()??null})
  return new Map(rows.map(row=>[row.boss,row.player_count]))
}

export function listScores(boss:string,hunter:HunterId,era:RankingEra='current') {
  if(offlineHunt) return Promise.resolve<RankingEntry[]>([])
  return rpc<RankingEntry[]>(rankingOperation('list_scores',era),{p_boss:boss,p_hunter:hunter})
}
export async function beginRun(boss:string,hunter:HunterId):Promise<RankingRun> {
  if(!player) {
    player=existingPlayer()??crypto.randomUUID()
    try { localStorage.setItem(playerKey,player) } catch { /* Keep the current session playable. */ }
  }
  const ticket=await rpc<string>(rankingOperation('begin_run'),{p_boss:boss,p_hunter:hunter,p_player:player})
  return {boss,hunter,player,ticket}
}
function runArgs(run:RankingRun) { return {p_boss:run.boss,p_hunter:run.hunter,p_player:run.player,p_ticket:run.ticket} }
export function finishRun(run:RankingRun) { return rpc<number>(rankingOperation('finish_run'),runArgs(run)) }
export async function saveScore(run:RankingRun,nickname:string) {
  const [score]=await rpc<RankingSave[]>(rankingOperation('save_score'),{...runArgs(run),p_nickname:nickname})
  if(!score) throw new Error('Missing ranking result')
  return score
}

export function rankingTime(ms:number) {
  const seconds=Math.floor(ms/1000)
  return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`
}
