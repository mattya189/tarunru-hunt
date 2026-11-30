import { tidebeast, type MonsterData } from './config'
import { ganmel } from './ganmel/config'
import { kabamagia } from './kabamagia/config'
import { kogobon } from './kogobon/config'
import { kouencho } from './kouencho/config'
import { revotenshi, variant } from './revotenshi/config'
import { sabottenanbon, sabottenanbonOvergrowth } from './sabottenanbon/config'

export type GuildQuest = {
  id: string
  rank: number
  name: string
  targets: readonly [MonsterData, ...MonsterData[]]
  brief: string
  report?: string
  promotion?: { rank: number; requires: readonly string[] }
}

export const guildQuests: readonly GuildQuest[] = [
  { id:'shore-thorns', rank:1, name:'石浜の針騒ぎ', targets:[sabottenanbon],
    brief:'石浜の見回りが棘に追い返された。浜への道を開けてほしい。' },
  { id:'shore-brute', rank:1, name:'波打ち際の乱暴者', targets:[kogobon],
    brief:'コウゴボンが夜明け前から暴れている。浜の調査に出られるようにしてくれ。' },
  { id:'shore-embers', rank:1, name:'火の粉が降る浜', targets:[kouencho],
    brief:'海風に乗って火の粉が飛んでくる。浜の上を旋回するコウエン鳥を討伐しよう。' },
  { id:'temple-hammer', rank:1, name:'崩れた参道の暴れ者', targets:[ganmel],
    brief:'神殿の参道をガンメルが転がり回っている。回転が止まったところを狙おう。' },
  { id:'shore-emergency', rank:1, name:'浜を渡る巨影', targets:[tidebeast],
    brief:'石浜の奥にタルンルソルクが現れた。討伐して浜の調査を終えよう。',
    report:'浜は静かになった。現場に残る泥の足跡は、内陸の遺跡へ続いている。',
    promotion:{rank:2, requires:['shore-thorns','shore-brute']} },
  { id:'shore-overgrowth', rank:2, name:'泥に突き刺さる狂棘', targets:[sabottenanbonOvergrowth],
    brief:'泥の足跡の周囲を狂棘個体がふさいでいる。棘が爆ぜる位置を見て踏み込もう。' },
  { id:'wind-track', rank:2, name:'泥道を塞ぐ翼', targets:[revotenshi],
    brief:'足跡の先でレボテンシが旋回している。障壁が張られたら分身体へ照準を切り替えよう。' },
  { id:'temple-variant', rank:2, name:'回廊を渡る羽音', targets:[variant],
    brief:'遺跡に亜種が入り込んだ。翼が放つ衝撃波を見切ろう。' },
  { id:'shore-temple-relay', rank:2, name:'石浜から参道へ', targets:[kogobon,ganmel],
    brief:'石浜でコウゴボン、続いて古代神殿跡地でガンメルを討伐する。体力・スタミナ・回復薬の残りは次の戦闘へ持ち越す。' },
  { id:'heian-emergency', rank:2, name:'泥魔獣、回廊に立つ', targets:[kabamagia],
    brief:'泥が平安廃墟の回廊へ流れ込んでいる。泥を取り込むカバマジアを叩いて大技を止めよう。',
    report:'廃墟の泥が止まり、石浜の調査は完了。密林では滝のしぶきが空へ昇ったという。',
    promotion:{rank:3, requires:['shore-overgrowth','wind-track']} },
]

const storageKey='megane-hunt-guild-v1'

export type GuildProgress = { rank: number; cleared: readonly string[] }

export function readGuildProgress(): GuildProgress {
  try {
    const saved=JSON.parse(localStorage.getItem(storageKey)??'null')
    if (saved && Number.isSafeInteger(saved.rank) && saved.rank>=1 && Array.isArray(saved.cleared)) {
      return {rank:saved.rank,cleared:saved.cleared.filter((id:unknown)=>typeof id==='string')}
    }
  } catch { /* Start at MR1 when the save is unavailable. */ }
  return {rank:1,cleared:[]}
}

export function guildQuestAvailable(quest:GuildQuest, progress:GuildProgress) {
  return quest.rank<=progress.rank && (!quest.promotion ||
    progress.cleared.includes(quest.id) || quest.promotion.requires.every(id=>progress.cleared.includes(id)))
}

export function clearGuildQuest(quest:GuildQuest, progress:GuildProgress) {
  const saved=readGuildProgress()
  const updated={
    rank:Math.max(saved.rank,progress.rank,quest.promotion?.rank??1),
    cleared:[...new Set([...saved.cleared,...progress.cleared,quest.id])],
  }
  try { localStorage.setItem(storageKey,JSON.stringify(updated)) } catch { /* Keep progress for this session. */ }
  return updated
}

export function rankTwoKeyCompletion(progress:GuildProgress) {
  const ids=guildQuests.find(quest=>quest.rank===2 && quest.promotion?.rank===3)?.promotion?.requires??[]
  const cleared=ids.filter(id=>progress.cleared.includes(id)).length
  return {cleared,total:ids.length,complete:ids.length>0 && cleared===ids.length}
}

export function rankOneCompletion(progress:GuildProgress) {
  const quests=guildQuests.filter(quest=>quest.rank===1)
  const cleared=quests.filter(quest=>progress.cleared.includes(quest.id)).length
  return {cleared,total:quests.length,complete:quests.length>0 && cleared===quests.length}
}
