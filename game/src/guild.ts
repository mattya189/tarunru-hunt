import type { HunterId } from './rankings'
import { quests } from './quests'

type Rank = 1 | 2 | 3
export type GuildQuest = {
  id: string
  rank: Rank
  hunt: (typeof quests)[number]
  brief: string
  recommended: HunterId
  note: string
  emergency?: true
  promotion?: Rank
}

function request(rank:Rank, boss:string, brief:string, recommended:HunterId, note:string,
  options:Pick<GuildQuest,'emergency'|'promotion'> & {savedId?:string}={}):GuildQuest {
  const hunt=quests.find(quest=>quest.monster.id===boss && !quest.event)
  if(!hunt) throw new Error(`Unknown guild hunt: ${boss}`)
  const {savedId, ...progression}=options
  return {id:savedId??boss,rank,hunt,brief,recommended,note,...progression}
}

export const guildQuests: readonly GuildQuest[] = [
  request(1,'kogobon','コウゴボンが石浜を荒らしている。見回りが通れるようにしてくれ。','greatsword','攻撃3回の後に息切れする。そこを狙おう。',{savedId:'shore-brute'}),
  request(1,'MON_001','浜の見回りが飛んでくる棘に追い返された。サボッテンアンボンを討伐してくれ。','greatsword','足元に棘が残ったら爆発の範囲外へ。',{savedId:'shore-thorns'}),
  request(1,'monster001','石浜の奥にタルンルソルクが現れた。討伐してくれ。','greatsword','跳躍プレスの着地点を見て横に避けよう。',{savedId:'shore-emergency'}),
  request(1,'ganmel','神殿の参道をガンメルが転がり回っている。道を開けてくれ。','greatsword','回転中の頭に攻撃を当てると転倒を狙える。',{savedId:'temple-hammer'}),
  request(1,'kouencho','海風に乗って火の粉が降ってくる。浜を旋回するコウエン鳥を討伐してくれ。','flare','炎輪を回避し、低く降りたところを狙おう。',{savedId:'shore-embers',emergency:true,promotion:2}),

  request(2,'revotenshi-variant','神殿の回廊にレボテンシ亜種が入り込んだ。調査の前に討伐してほしい。','flare','翼風圧の範囲外へ。両翼が地面に刺さったら反撃。',{savedId:'temple-variant'}),
  request(2,'kabamagia','平安廃墟へ泥が流れ込んでいる。泥を取り込んでいるカバマジアを討伐してくれ。','flare','泥を踏むと被ダメージが増える。泥の流れを避けよう。',{savedId:'heian-emergency'}),
  request(2,'revotenshi','見回りの先でレボテンシが旋回している。分身にも注意して討伐してくれ。','flare','障壁が張られたら分身2体へ照準を切り替えよう。',{savedId:'wind-track'}),
  request(2,'MON_001_OVERGROWTH','狂棘個体が一帯をふさいでいる。これ以上棘が広がる前に頼む。','flare','弾幕を避けた先にも棘の爆発が残る。',{savedId:'shore-overgrowth'}),
  request(2,'terracular-raven','黒い翼の機械が刻印を残している。テラキュラーレイヴンを止めてくれ。','reaper','足元に刻印が出たら光る円から離れよう。'),
  request(2,'kouper-toiper','神殿に貼り付いた呪紙が次々に爆ぜている。紙蛇を討伐してくれ。','flare','呪紙が付いたら6秒以内に回避を2回。',{emergency:true,promotion:3}),

  request(3,'tarunru-emperor','浜に戻った見回りが、逃げ道を先にふさぐタルンルソルクを見たそうだ。討伐を頼む。','greatsword','後ろ回避を繰り返すと退路を狩られる。'),
  request(3,'shikouki','紫の結晶が増え続けている。結晶を生み出す紫煌機を止めてくれ。','greatsword','光線は結晶で分岐する。紫煌天獄の着地点から離れよう。'),
  request(3,'manbunwaldo','炎と氷をまとう翼竜が平安廃墟に現れた。マンブンワルドを討伐してくれ。','reaper','飛翔中は攻撃が通らない。着地を狙おう。'),
  request(3,'kogobon-emperor','平安廃墟でコウゴボンの特異個体が確認された。討伐を頼む。','greatsword','主力技2発で力尽きる。横回避を繰り返さないこと。'),
  request(3,'kouper-raven-duo','神殿跡地に呪紙と黒羽が舞っている。コウパートイパーとテラキュラーレイヴンを両方討伐してくれ。','flare','呪紙を避けた先でも、別方向からの光線に注意。'),
  request(3,'wanda-butterfly-king','神の山頂を暴風が覆っている。集会所の総力を挙げて天翼皇を討伐する。','flare','青緑の影を狙い、必殺技ごとの安全地帯へ。',{emergency:true}),
]

const storageKey='megane-hunt-guild-v1'
const keysRequired=2

export type GuildProgress = { rank: number; cleared: readonly string[] }

export function readGuildProgress(): GuildProgress {
  try {
    const saved=JSON.parse(localStorage.getItem(storageKey)??'null')
    if (saved && Number.isSafeInteger(saved.rank) && saved.rank>=1 && Array.isArray(saved.cleared)) {
      return {rank:Math.min(3,saved.rank),cleared:saved.cleared.filter((id:unknown)=>typeof id==='string')}
    }
  } catch { /* Start at MR1 when the save is unavailable. */ }
  return {rank:1,cleared:[]}
}

export function keyCompletion(rank:number, progress:GuildProgress) {
  const cleared=guildQuests.filter(quest=>quest.rank===rank && !quest.emergency && progress.cleared.includes(quest.id)).length
  return {cleared:Math.min(cleared,keysRequired),total:keysRequired,complete:cleared>=keysRequired}
}

export function guildQuestAvailable(quest:GuildQuest, progress:GuildProgress) {
  return quest.rank<=progress.rank && (!quest.emergency || keyCompletion(quest.rank,progress).complete)
}

export function clearGuildQuest(quest:GuildQuest, progress:GuildProgress) {
  const saved=readGuildProgress()
  const updated={
    rank:Math.max(saved.rank,progress.rank,quest.promotion??1),
    cleared:[...new Set([...saved.cleared,...progress.cleared,quest.id])],
  }
  try { localStorage.setItem(storageKey,JSON.stringify(updated)) } catch { /* Keep progress for this session. */ }
  return updated
}

export function rankTwoKeyCompletion(progress:GuildProgress) {
  return keyCompletion(2,progress)
}

export function rankOneCompletion(progress:GuildProgress) {
  const quests=guildQuests.filter(quest=>quest.rank===1)
  const cleared=quests.filter(quest=>progress.cleared.includes(quest.id)).length
  return {cleared,total:quests.length,complete:cleared===quests.length}
}
