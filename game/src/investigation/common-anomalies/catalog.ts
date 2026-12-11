import type { CommonAnomaly, Trigger } from './types'

const profiles = {
  tempo: { trigger: 'attack-ended', tag: 'timing', opening: true, defense: [true, true, true] },
  pursuit: { trigger: 'attack-started', tag: 'steering', opening: false, defense: [true, true, true] },
  ground: { trigger: 'interval', tag: 'ground', opening: false, defense: [false, false, true] },
  pressure: { trigger: 'phase-changed', tag: 'pressure', opening: true, defense: [true, true, true] },
  summon: { trigger: 'phase-changed', tag: 'summon', opening: true, defense: [true, true, true] },
  armor: { trigger: 'monster-hit', tag: 'armor', opening: true, defense: [true, true, true] },
  vision: { trigger: 'interval', tag: 'visibility', opening: false, defense: [true, true, true] },
  restrain: { trigger: 'player-hit', tag: 'control', opening: true, defense: [true, true, true] },
  spell: { trigger: 'interval', tag: 'projectile', opening: false, defense: [true, true, true] },
} as const satisfies Record<string, { trigger: Trigger; tag: string; opening: boolean; defense: readonly [boolean,boolean,boolean] }>

type Row = readonly [id: string, name: string, description: string, profile: keyof typeof profiles,
  danger: 1 | 2 | 3 | 4 | 5, trigger?: Trigger]

// Draft design intent only. Each row may override its preset independently in define().
const rows = [
  ['kyousoku','狂速','予兆後、一部の攻撃動作が速くなる。','tempo',1],
  ['rengeki','連撃','攻撃の終わりに追加の一撃を予告する。','tempo',1],
  ['chien','遅延','一部の攻撃で振り下ろしを遅らせる。','tempo',1,'attack-started'],
  ['tsuiseki','追跡','予兆の前半だけ狙いを追従させる。','pursuit',1],
  ['shindou','震動','着地を起点に地面へ震動を広げる。','ground',1,'attack-ended'],
  ['bousou','暴走','短時間だけ突進を繰り返す。','pressure',2],
  ['kakusei','覚醒','体力低下後に一部の技を一時強化する。','pressure',2,'monster-hit'],
  ['shimetsu','死滅','体力が少なくなると力を溜めて周囲に放つ。','ground',3,'monster-hit'],
  ['soukon','双魂','本体の攻撃にもう一つの霊が時間差で応える。','summon',2],
  ['teni','転移','予兆で示した位置に姿を移す。','pursuit',1,'attack-ended'],
  ['gyakushuu','逆襲','被弾直後に予告付きの反撃を行う。','tempo',2,'monster-hit'],
  ['hansha','反射','予告した短い時間だけ飛び道具に反応する。','armor',2],
  ['kyodaika','巨大化','短時間だけ体と攻撃の届く範囲が広がる。','pressure',2],
  ['waishouka','矮小化','短時間だけ体が小さくなり動きが軽くなる。','pressure',2],
  ['bunretsu','分裂','本体と別に短命の小型個体が現れる。','summon',3],
  ['kansen','感染','接触で移る印を残す。','restrain',2],
  ['bakuretsu','爆裂','攻撃が終わった場所に遅れて爆発を起こす。','ground',2,'attack-ended'],
  ['zanei','残影','通過地点に攻撃を予告する残像を残す。','ground',2,'attack-ended'],
  ['raigeki','雷撃','予告円に落雷を発生させる。','ground',1],
  ['hyouketsu','氷結','足元に冷気の領域を残す。','ground',2],
  ['gekidoku','劇毒','踏み込み続けると毒を受ける領域を残す。','ground',2],
  ['jirai','地雷','予告表示のある地雷を置く。','ground',2],
  ['kyuuin','吸引','予告した位置へプレイヤーを引き寄せる。','restrain',2,'interval'],
  ['juuryoku','重力','短時間だけ動きにくい領域を作る。','restrain',3,'interval'],
  ['ankoku','暗黒','視界を暗くするが攻撃予兆は残す。','vision',2],
  ['fuuin','封印','特定の行動を短時間だけ封じる。','restrain',3],
  ['saisei','再生','妨害できる予兆を経て体力を回復する。','armor',2,'interval'],
  ['reiheki','霊壁','予兆後に短時間だけ霊の壁を張る。','armor',2,'phase-changed'],
  ['kyoumei','共鳴','既存の予兆に呼応して別の位置にも波を出す。','ground',3,'attack-ended'],
  ['fuantei','不安定','予兆終了前に範囲が一度だけ変わる。','ground',2],
  ['tekiou','適応','同じ攻撃を繰り返すと短時間だけ耐性を得る。','armor',3],
  ['kettou','決闘','一時的に対峙する範囲を指定する。','ground',3,'phase-changed'],
  ['hakai','破戒','一部の追加攻撃をガードできなくする。','ground',3,'attack-ended'],
  ['genwaku','幻惑','実際の攻撃判定を持たない幻を見せる。','vision',2],
  ['chinmoku','沈黙','特定の固有技を短時間だけ止める。','restrain',3],
  ['danzetsu','断絶','場を横切る線状攻撃を予告する。','ground',3],
  ['hoshoku','捕食','溜めを妨害できる捕食動作を行う。','armor',3,'interval'],
  ['chikusei','蓄勢','露出した溜めの間に次の一撃を強化する。','tempo',2],
  ['gouyoku','強欲','連続攻撃後に欲張った一撃と長い隙を作る。','tempo',2],
  ['onkon','怨恨','一定の被弾後に反撃の印を刻む。','tempo',3,'monster-hit'],
  ['eisei','衛星','周囲を回る弾が予兆後に離れる。','spell',2],
  ['kourin','光輪','隙間のある光の輪を外側へ広げる。','spell',2],
  ['juuji','十字','十字の線を予告してから攻撃する。','ground',2],
  ['sousha','掃射','向きを予告した後、弾を扇状に放つ。','spell',3,'attack-ended'],
  ['tsuirai','追雷','追従が止まった地点へ時間差で落雷する。','ground',3],
  ['ryuusei','流星','複数の着弾地点を予告して順に落とす。','ground',3],
  ['juwan','呪腕','予告地点から腕が伸びて攻撃する。','ground',3],
  ['rasen','螺旋','螺旋に進む弾の間に通り道を残す。','spell',3],
  ['hankyou','反響','元の攻撃が終わった後、一度だけ反響する。','tempo',3],
  ['houraku','崩落','予告した位置に瓦礫を落とす。','ground',3],
  ['jigen','時限','カウントダウン後に指定地点で爆発する。','ground',3],
  ['suijaku','衰弱','被弾時に短い弱体の印を付ける。','restrain',3],
  ['juin','呪印','印が溜まると予兆を経て追加効果が起こる。','restrain',3],
  ['fushoku','腐食','腐食する場所を一時的に作る。','ground',3],
  ['kokatsu','枯渇','短時間だけスタミナ回復へ干渉する。','restrain',4],
  ['kisei','寄生','外せる寄生体を取り付ける。','summon',4,'player-hit'],
  ['tsuihou','追放','警告後に指定地点から押し出す。','restrain',4,'interval'],
  ['saiin','災印','危険の印が順番に発動する。','ground',4],
  ['kousoku','拘束','予告攻撃が当たると短時間だけ足を止める。','restrain',4,'attack-started'],
  ['jishoku','時蝕','予兆のある短い区間で戦闘のテンポがずれる。','tempo',4],
  ['kakushin','核心','露出した核を狙える時間と防護時間を切り替える。','armor',4,'phase-changed'],
  ['kekkai','結界','退路を残した形で一時的な境界線を作る。','ground',4],
  ['kumotsu','供物','供物を破壊できないと一部の技が強まる。','summon',4],
  ['yuugou','融合','別の霊体と短時間だけ融合する。','summon',4],
  ['kiseikaku','寄生核','破壊できる核を通じて本体を一時強化する。','summon',4],
  ['fukushuu','復讐','味方が倒れた後、予告付きの強化を行う。','pressure',4,'monster-defeated'],
  ['gyakuten','逆転','体力低下時に攻撃パターンが一時的に変わる。','pressure',5,'monster-hit'],
  ['bunshin-meikyuu','分身迷宮','本体の位置に手掛かりを残しつつ幻の分身を使う。','summon',5],
  ['rinne','輪廻','瀕死時に妨害できる回復準備を行う。','armor',5,'monster-hit'],
  ['shuuen','終焉','長い予兆の後に退路付きの終盤攻撃を行う。','ground',5,'monster-hit'],
] as const satisfies readonly Row[]

function define([id, name, description, profile, danger, trigger]: Row, override: Partial<CommonAnomaly> = {}): CommonAnomaly {
  const p = profiles[profile]
  const [guard, justGuard, dodge] = p.defense
  const forbiddenMechanics: CommonAnomaly['forbiddenMechanics'] =
    profile === 'ground' ? ['reserved-ground'] : profile === 'summon' ? ['summons'] :
    profile === 'armor' ? ['armor'] : profile === 'pursuit' ? ['airborne'] : undefined
  const excludes = id === 'kyodaika' ? ['waishouka'] : id === 'kisei' ? ['kiseikaku'] : undefined
  const maxMonsterHpRatio = ['kakusei', 'shimetsu', 'gyakuten', 'rinne', 'shuuen'].includes(id) ? 0.25 : undefined
  return {
    id, name, description, kind: 'common', revision: 1, status: 'draft',
    danger, cost: danger, minLevel: [1, 200, 400, 600, 900][danger - 1],
    activation: { trigger: trigger ?? p.trigger, maxMonsterHpRatio, probability: 0.3,
      cooldownMs: 10000 + danger * 2000, durationMs: 2400 },
    damage: { base: 0, radiusM: 0 }, // Unspecified until the individual effect has been tuned.
    scaling: { damageAtCap: 1.45, radiusAtCap: 1.15, durationAtCap: 1.2, chanceBonusAtCap: 0.12, rankStep: 0.08 },
    defense: { guard, justGuard, dodge }, forbiddenMechanics, excludes,
    safety: { dodge, reposition: true, pressuresOpening: p.opening, openingMs: 900,
      tags: [p.tag], excludesTags: profile === 'ground' ? [p.tag, 'control', 'steering', 'visibility'] : [p.tag] },
    presentation: { warning: name + 'の予兆', warningMs: 1000, effectKey: 'common-' + id },
    xpMultiplier: 1, ...override,
  }
}

function freezeDefinition(a: CommonAnomaly): CommonAnomaly {
  for (const record of [a.activation, a.damage, a.scaling, a.defense, a.safety, a.presentation]) Object.freeze(record)
  for (const list of [a.excludes, a.fields, a.monsters, a.forbiddenMechanics, a.safety.tags, a.safety.excludesTags]) {
    if (list) Object.freeze(list)
  }
  return Object.freeze(a)
}

export const COMMON_ANOMALIES: readonly CommonAnomaly[] = Object.freeze(rows.map(row => freezeDefinition(define(row))))
