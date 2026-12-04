import { dokudoku, moves as kokkoMoves } from './dokudoku/config'
import { darkFlare, darkFlareMoves, darkFlareOnslaught } from './dark-flare/config'
import { earthKabaWaves } from './kabamagia/earth-waves'
import { summitTrio } from './summit-trio/config'
import { dosPou, earthDosPou, pouMoves } from './dos-pou/config'
import { earthUtsumania, utsumania, moves as curseMoves } from './utsumania/config'
import { earthWraith, wraith, moves as wraithMoves } from './wraith/config'
import { earthGaldhand, galdhand, moves as galdhandMoves } from './galdhand/config'
import { manbunwaldo, moves } from './manbunwaldo/config'
import { kabamagia } from './kabamagia/config'
import { ganmel, attacks as ganmelAttacks } from './ganmel/config'
import { tidebeast, type MonsterData } from './config'
import { earthTarunruDuo } from './earth-tarunru-duo'
import { emperor } from './emperor/config'
import { kogobon } from './kogobon/config'
import { kogobonEmperor } from './kogobon/emperor-config'
import { variant, revotenshi, veteran } from './revotenshi/config'
import { sabottenanbon, sabottenanbonOvergrowth } from './sabottenanbon/config'
import { shikouki } from './shikouki/config'
import { raven } from './raven/config'
import { kouencho } from './kouencho/config'
import { wanda } from './wanda/config'
import { kouper } from './kouper/config'
import { paperAndRaven } from './duo/config'
import { earthTarunruVariant, tarunruVariant, moves as starfallMoves } from './starfell/config'
import { cactusRevenge } from './sabottenanbon/revenge-config'

export const difficultyInfo = {
  1: { name: '★1', description: '初級' },
  2: { name: '★2', description: '中級' },
  3: { name: '★3', description: '上級' },
  4: { name: '★4', description: '超上級' },
  emperor: { name: 'エンペラー', description: '最高難度' },
} as const
export const difficulties = [1, 2, 3, 4, 'emperor'] as const
export type Difficulty = typeof difficulties[number]

interface HuntQuest {
  monster: MonsterData
  name: string
  difficulty: Difficulty
  event?: true
  extraOnly?: true
  clearCondition?: string
  eventModifier?: string
  briefing?: string
  icon: string
  companionIcon?:string
  thirdIcon?:string
  targets?:readonly string[]
  species?: string
  englishName?: string
  attacks: string
  advice: readonly string[]
}

export const veteranQuest: HuntQuest = {
  monster:veteran, name:veteran.name, difficulty:4, icon:'revotenshi',
  attacks:'高速翼竜巻、天裂光線、踏み込みスピン、裂翼返し、光線置き、風杭落とし、分身召喚、断空光陣',
  advice:['先に持ち上げた翼を見て射線の横へ。二発目は逆の翼から来る。','翼を畳んだ後や着地で体勢を崩した時が反撃の好機。'],
}

export const summitTrioQuest:HuntQuest={
  monster:summitTrio, name:summitTrio.name, difficulty:4, icon:'wanda-butterfly-king',
  companionIcon:'shikouki', thirdIcon:'kabamagia',
  targets:[wanda.name,shikouki.name,kabamagia.name], clearCondition:'3体すべての討伐',
  briefing:'神の山頂にワンダ、紫煌機、カバマジアが同時に出現。目標は約3分。',
  attacks:'ワンダの重力攻撃と必殺技、紫煌機の追尾照準・結晶攻撃、カバマジアの先読み突進・泥攻撃',
  advice:[
    'ワンダの大技と直後の隙に集中しよう。地面の光輪にも攻撃が届く。',
    '紫煌機は発射直前まで射線を修正する。線が止まってから横へ。紫煌天獄は使わない。',
    '走る先に泥弾が落ちる。泥を避け、泥力を溜め始めたらカバマジアへの攻撃で削ろう。',
  ],
}
export const darkFlareExtraQuest:HuntQuest={
  monster:darkFlare,name:'封印の先の黒い炎',difficulty:4,icon:'dark-flare',extraOnly:true,
  targets:['闇堕ちフレアと召喚モンスター6体'],clearCondition:'闇堕ちフレアと召喚モンスター6体の討伐',
  attacks:Object.values(darkFlareMoves).map(move=>move.label).join('、'),
  advice:['75％・50％・25％で2体ずつ召喚。両方倒すとバリアが解ける。25％で怒り状態になる。'],
}
export const darkFlareOnslaughtQuest:HuntQuest={
  ...darkFlareExtraQuest,monster:darkFlareOnslaught,name:'闇堕ちフレア',extraOnly:undefined,
}
export const onslaughtQuests: readonly HuntQuest[] = [veteranQuest,summitTrioQuest,darkFlareOnslaughtQuest]
export const isRankedQuest=(quest:HuntQuest)=>!quest.event&&!quest.extraOnly
export const onslaughtUnlocked=(quest:HuntQuest,veteranWon:boolean,darkFlareWon:boolean)=>
  quest===darkFlareOnslaughtQuest?darkFlareWon:veteranWon


export const earthGanmelTrio:MonsterData={
  ...ganmel,id:'earth-ganmel-trio',fieldId:'FIELD_007',
}

export const quests: readonly HuntQuest[] = [
  {
    monster:dokudoku,name:'金雨の密林（試作）',difficulty:3,event:true,icon:'dokudoku-kokko',
    species:'菌冠鳥竜種',englishName:'Dokudoku Kokko',clearCondition:'ドクドクコッコー1体の討伐',
    briefing:'深緑の密林で、毒と金粉を操る鳥竜を狩る。試作版。全国ランキングなし。',
    attacks:Object.values(kokkoMoves).map(move=>move.label).join('、'),
    advice:['金粉が付いたら、予兆中の追撃で帯電する。攻撃を回避で抜けるか、回避を2回使って金粉を剥がそう。','背後にいると尻尾技を使う。正面に回り込んでも、フリフリンの最後に広がる毒の波には注意。','コケ突進は2回目の線まで横に抜ける。転倒・着地・必殺直後は反撃のチャンス。'],
  },
  {
    monster:earthTarunruDuo,name:'かわいいプロレス',difficulty:2,icon:'tarunru',companionIcon:'tarunru',
    targets:['タルンルソルク2体'],clearCondition:'タルンルソルク2体の討伐',
    attacks:'腕薙ぎ、突進、回転、跳躍プレス、潮鳴り震波',
    advice:['2体同時に出現する。照準を切り替え、片方ずつ倒して数を減らそう。'],
  },
  {
    monster:earthDosPou,name:'危ない機械',difficulty:2,icon:'dos-pou',
    targets:[earthDosPou.name+'1体'],clearCondition:'ドスπ・na・ポウ1体の討伐',
    attacks:Object.values(pouMoves).map(move=>move.label).join('、'),
    advice:['イベント個体より攻撃の発生と動作が速い。必殺技では電気玉が2つ回る。'],
  },
  {
    monster:earthWraith,name:'落ちたメガネ',difficulty:2,icon:'wraith',
    targets:[earthWraith.name+'1体'],clearCondition:earthWraith.name+'1体の討伐',
    attacks:Object.values(wraithMoves).map(move=>move.label).join('、'),
    advice:['攻撃の速さはイベント個体と同じ。広がった予告線や赤い円の外へ早めに出よう。','三界封霧の最後は白い切れ目が安全。霧爆発の直後が反撃の好機。'],
  },
  {
    monster:earthGanmelTrio,name:'憎いハンマー達',difficulty:2,icon:'ganmel',companionIcon:'ganmel',thirdIcon:'ganmel',
    targets:['ガンベル3体'],clearCondition:'ガンベル3体の討伐',
    attacks:Object.values(ganmelAttacks).map(attack=>attack.name).join('、'),
    advice:['通常のガンベルが3体同時に出現する。予告線を横に避け、1体ずつ頭部を狙おう。'],
  },
  {
    monster:earthTarunruVariant,name:'短足はかわいい',difficulty:3,icon:'tarunru',
    targets:[earthTarunruVariant.name+'1体'],clearCondition:earthTarunruVariant.name+'1体の討伐',
    attacks:Object.values(starfallMoves).map(move=>move.label).join('、'),
    advice:['魔弾や波動は横へ。星牢落としは光る継ぎ目を壊して脱出し、着地後の衝撃波にも備えよう。'],
  },
  {
    monster:earthKabaWaves,name:'カバすぎる',difficulty:3,icon:'kabamagia',companionIcon:'kabamagia',thirdIcon:'kabamagia',
    targets:['カバマジア6体'],clearCondition:'1体、2体、3体の3ウェーブで計6体を討伐',
    attacks:'重量突進、大口噛みつき、重圧ボディプレス、泥弾吐き、横転圧殺、泥魔散布、泥魔大崩壊',
    advice:['1体、2体、3体の順に出現。ウェーブ間の回復はない。泥に足を取られないように立ち回ろう。'],
  },
  {
    monster:earthUtsumania,name:'暗い空',difficulty:2,icon:'utsumania',
    targets:['ウツマニア1体'],clearCondition:'ウツマニア1体の討伐',
    attacks:Object.values(curseMoves).map(move=>move.label).join('、'),
    advice:['呪縛の糸が人形につながると、ウツマニアの攻撃力が一時的に上がる。つながる前に人形を壊そう。'],
  },
  {
    monster:earthGaldhand,name:'魔の手が迫る',difficulty:2,icon:'galdhand',
    targets:['ガルドハンド1体'],clearCondition:'ガルドハンド1体の討伐',
    attacks:Object.values(galdhandMoves).map(move=>move.label).join('、'),
    advice:['紫の攻撃を2回ガードしてダウンを取ったら手首の紫晶を狙おう。赤い握り潰しは横へ。'],
  },

  {
    monster: sabottenanbon, name: 'サボッテンアンボン（通常）', difficulty: 1, icon: 'sabottenanbon',
    attacks: '三連棘、正面ブレス、回転ブレスと棘の一斉爆発',
    advice: [
      '棘を構えたら、正面から横へ移動して射線を外す。避けたあとに一発ずつ斬り込もう。',
      '怒っている間のブレスは口の向きに追従する。構えを見たら早めに側面へ回る。',
      '足元に爆発の予兆が出たら範囲外へ。棘の一斉爆発が終わったあとは、近づいて反撃しやすい。',
    ],
  },
  {
    monster: kogobon, name: kogobon.name, difficulty: 1, icon: 'kogobon',
    attacks: '咆哮、叩きつけ、跳び込み',
    advice: [
      '咆哮はガードするか、扇形の横へ抜ける。ガードするとHPダメージを大きく減らせる。',
      '叩きつけは円の外へ歩き、跳び込みは着地点の予告を見て横へ回避。攻撃が終わったら反撃しよう。',
      '攻撃を3回出すたびに5秒間息切れする。落ち着いて近づいて大剣を振ろう。',
    ],
  },
  {
    monster: kouencho, name: kouencho.name, difficulty: 1, icon: 'kouencho',
    attacks: '火炎弾、火翼急襲、火翼回転、火羽落とし、火炎放射、全域炎輪',
    advice: [
      '炎翼鳥種。炎の予告を横へ抜けて、低く降りたところに反撃しよう。',
      '全域炎輪では足元に迫る炎の波に合わせて回避。波が消えた後は低空で4秒間動けなくなる。',
    ],
  },
  {
    monster: ganmel, name: ganmel.name, difficulty: 1, icon: 'ganmel',
    species: '人工物種 · 打撃・振動', englishName: '槌転獣 Ganmel',
    attacks: '正面叩きつけ、回転突進、大回転薙ぎ払い、跳躍プレス、地面振動、暴走連続回転',
    advice: [
      '反り返ったら左右へ。横倒しになったら予告線を横切ってかわそう。着地予告と振動の円は外へ出る。',
      '回転中に頭部を攻撃すると火花が出る。何度か当てるか強い一撃を当てると転倒し、頭部へのダメージが増える。',
      '顔が赤くなると暴走連続回転を使う。向き直るたびに次の進路を見て横へ。3回目をかわしたら反撃のチャンス。',
    ],
  },
  {
    monster: kabamagia, name: kabamagia.name, difficulty: 2, icon: 'kabamagia',
    species: '牙獣種', englishName: '泥魔獣 Kabamagia',
    attacks: '重量突進、大口噛みつき、重圧ボディプレス、泥弾吐き、横転圧殺、泥魔散布、泥魔大崩壊',
    advice: [
      '泥は本体へ向かう。触れると4秒間、歩く速度が1割落ちて被ダメージが2倍になる。泥の流れる道を避けて攻めよう。',
      '突進は横へ、噛みつきは側面へ。横に長居すると横転圧殺が来る。泥弾は着弾の円の間を抜けよう。',
      '攻撃で泥力を削れる。必殺技の集中時に80%未満まで削れば転倒する。間に合わなければ迫る波を回避・ガードするか、予告円の外へ。',
    ],
  },
  {
    monster: tidebeast, name: tidebeast.name, difficulty: 2, icon: 'tarunru',
    attacks: '腕薙ぎ、突進、回転、跳躍プレス、潮鳴り震波',
    advice: [
      '片腕を引いたら腕薙ぎ、身をかがめたら突進。横にかわして、攻撃が終わってから近づく。',
      '跳躍プレスは着地点から離れ、潮鳴り震波は波の隙間を抜ける。大きな技のあとに溜め斬りを狙える。',
    ],
  },
  {
    monster: variant, name: variant.name, difficulty: 2, icon: 'revotenshi-variant',
    attacks: '片翼なぎ払い、跳び踏み、尾の打ち下ろし、両翼突き刺し、翼風圧、双翼地裂',
    advice: ['両翼を上げたら斜め横へ。刺さった翼爪を狙おう。','翼風圧は範囲外へ。双翼地裂は波が届く瞬間に回避し、頭を狙おう。'],
  },
  {
    monster: revotenshi, name: revotenshi.name, difficulty: 2, icon: 'revotenshi',
    attacks: '光線、スピン、翼の竜巻、無敵バリアと分身体召喚',
    advice: [
      '竜巻に当たると5秒間、移動方向が反転する。竜巻と光線は予兆を見て横へかわす。',
      'バリア中は本体のHPが少しずつ回復する。分身体を2体倒すとバリアが壊れるので、本体がダウンしている間に叩く。',
    ],
  },
  {
    monster: sabottenanbonOvergrowth, name: sabottenanbonOvergrowth.name, difficulty: 2, icon: 'sabottenanbon',
    attacks: '高密度の棘弾幕、正面・回転ブレス、広範囲の棘爆発',
    advice: [
      '通常個体より棘が多く、攻撃が速い。攻撃を欲張らず、予兆が出た時点で横に動く。',
      '足元に棘が残っているときは、ボスだけを見て追わず、爆発範囲の外に回ってから反撃する。',
    ],
  },
  {
    monster: raven, name: raven.name, difficulty: 2, icon: 'terracular-raven',
    attacks: '双腕連撃、黒翼回転、光線、黒羽、装甲突進、邪眼刻印、千眼黒翼陣',
    advice: [
      '種族は異形機械種。翼を広げたら円の外へ。装甲を構えたら予告線を横に抜ける。',
      '邪眼刻印は足元に固定される。光る円から歩いて出よう。怒り中は刻印と黒羽が増える。',
      '千眼黒翼陣では順番に出る射線を外し、最後の衝撃波までに本体から離れる。衝撃波のあとは反撃しやすい。',
    ],
  },
  {
    monster: shikouki, name: shikouki.name, difficulty: 3, icon: 'shikouki',
    attacks: '斬撃、連続穿刺、突進、結晶弾、光線、必殺技「紫煌天獄」',
    advice: [
      '結晶は大剣で破壊できる。光線が結晶に当たると分岐し、斬撃が当たると結晶が爆発する。',
      'HP60%以下で怒り、25%以下で暴走する。紫煌天獄では着地点の予告から離れ、着地後のダウンを狙う。',
      '紫煌天獄の着地衝撃波は直撃で144ダメージ。回避が間に合わないときはその場でガードする。',
    ],
  },
  {
    monster: kouper, name: kouper.name, difficulty: 3, icon: 'kouper-toiper',
    species: '紙蛇種 · 爆破', englishName: 'Kouper Toiper',
    attacks: '踏み込み頭突き、左右連続叩きつけ、蛇行滑走、横薙ぎ頭部打撃、飛び込み粉砕、胴体大旋回、直線連鎖爆破、爆紙地獄',
    advice: [
      '呪紙は緑から黄、赤へ変わって爆発する。踏んで付着したら6秒以内に回避を2回。',
      '頭突きと滑走は横に抜け、横薙ぎは背後へ。飛び込み粉砕の着地後は頭部への反撃を狙おう。',
      'HPが半分になると呪紙が着弾直後に爆発する。予告円を見て、直撃と周囲の爆発をまとめてかわす。',
      '爆紙地獄では3本の爆発列の間を抜け、赤く点滅する呪紙と最後の大爆破の円から離れる。大爆破後は3.5秒の隙ができる。',
    ],
  },
  {
    monster: manbunwaldo, name: manbunwaldo.name, difficulty: 3, icon: 'manbunwaldo',
    species: '翼竜種 · 炎／氷', englishName: 'Manbunwaldo',
    attacks: Object.values(moves).map(move=>move.label).join('、'),
    advice: [
      '平安廃墟で戦う。尾刃叩きつけと貫突は横へ。円環尾斬では胴に寄るか円の外へ。衝波は三本の隙間を抜ける。',
      'ガードせずに被弾すると氷化しやすくなり、注目度もたまる。回避やガードを使おう。青白くなったら尾薙ぎは三連になり、設置された氷は遅れて爆ぜる。',
      '飛翔中はすべての攻撃がすり抜ける。大剣の溜め斬り、魔法使いのフレア、死神の死線断ちと吸命は着地に合わせよう。',
      '大技の直撃が2回続くと力尽きる。尻尾を構えたら背後や側面も危険。刃が通る場所を見て一歩外す。',
      '氷天螺旋撃は高く飛ぶ。尾刃が横まで届くので、広い予告帯の外へ避け、残る結晶から離れる。爆発的拡散は咆哮で外周から退避。必殺後は反撃の好機。',
    ],
  },
  {
    monster: paperAndRaven, name:paperAndRaven.name, difficulty:4, icon:'kouper-toiper', companionIcon:'terracular-raven',
    targets:[kouper.name,raven.name],
    attacks:'呪紙の時間差爆発、爆紙地獄、双眼焼却光線、黒羽散弾、千眼黒翼陣',
    advice:[
      '古代神殿跡地でコウパートイパーとテラキュラーレイヴンを両方討伐する。',
      '2体の攻撃の予兆が切り替わる。呪紙を避けたあとも別方向からの光線に備えよう。',
      '戦闘中は各モンスターのアイコンをタップして狙いを切り替えられる。',
    ],
  },
  {
    monster: wanda, name: wanda.name, difficulty: 4, icon: 'wanda-butterfly-king',
    species: '天翼皇種 · 風／重力', englishName: 'Wanda Butterfly King',
    attacks: '天翼刃、皇刃十字斬、天空爆撃、重力吸引、三連天空波、天断光線、超高速降下斬撃、追跡暴風渦、必殺技「天空崩壊」「天皇終焉陣」',
    advice: [
      '地上の青緑の影を攻撃すれば、上空の本体に届く。照準ボタンでワンダをロックオンできる。',
      '三連天空波は足元に波が届く瞬間に回避。急降下は予告線の横に抜けるか、ガードでしのぐ。',
      '天空崩壊では青緑の安全地帯に入る。天皇終焉陣では光線と一緒に時計回りに動き、最後の紫の円から離れる。',
      'どちらの必殺技も、終了後に3秒の反撃チャンスがある。',
    ],
  },
  {
    monster: cactusRevenge, name:cactusRevenge.name, difficulty:4, event:true, icon:'sabottenanbon',
    targets:['サボッテンアンボン（通常）×3'],
    clearCondition:'3体討伐（タイム計測なし）',
    eventModifier:'移動 約2.6倍・攻撃 1.45倍速・被弾で瀕死',
    attacks:'三連棘、正面ブレス、回転ブレスと棘の一斉爆発',
    advice:[
      '3体が同時に出現する。移動は約2.6倍、攻撃は1.45倍速。直撃すると満タンからでも瀕死になる。',
      '照準は番号付きで個別に切り替えられる。3体を視界に入れながら、1体ずつ倒して数を減らそう。',
    ],
  },
  {
    monster:dosPou, name:'暴走！シネマワールドの四輪隊', difficulty:1, event:true, icon:'dos-pou',
    targets:[dosPou.name,'π・na・ポウ ×4（討伐対象外）'], species:'車輪獣 · 放電',
    clearCondition:'ドスπ・na・ポウ１体討伐（ランキングなし）',
    briefing:'シネマワールドの広場を、大きな車輪獣と４体の手下が占拠した。手下は転んでもすぐ起き上がる。電気玉が回りだしたら、次の受け手を止めるか、地面の予告円が出た瞬間に輪の外へ抜けてくれ。',
    attacks:Object.values(pouMoves).map(move=>move.label).join('、'),
    advice:[
      '照準はドス本体のみ。手下は攻撃に巻き込むと転び、約２秒で起き上がる。',
      '十字車輪は斜めに抜ける。盾役を１体転ばせるとドスが体勢を崩す。',
      '顔が赤くなると８秒間だけ移動が速くなる。攻撃の予告時間は変わらない。',
    ],
  },
  {
    monster:utsumania, name:'橋上に響く憂い', difficulty:2, event:true, icon:'utsumania',
    targets:['憂呪鬼ウツマニア'], species:'精神干渉型異形種 · 精神／呪い', englishName:'Utsumania',
    clearCondition:'ウツマニア1体の討伐',
    briefing:'戎橋に置き去りの人形から紫の輪が広がっている。刃を持つ主が頭を抱えたら、攻撃を止めて輪の外へ。日記に三度名前を書かれる前に討伐せよ。',
    attacks:Object.values(curseMoves).map(move=>move.label).join('、'),
    advice:['人形を壊すと対応する弾と汚染領域が消え、精神核が2.5秒露出する。','「離れてよ」は赤い円の外へ。「呪いの暴走」は青緑の輪の中へ。暴走後は4秒間反撃できる。',`日記の印が2個なら次の失敗で固定${curseMoves.diary.damage}ダメージ。日記を閉じるまでは回復薬を飲める。`],
  },
  {
    monster:wraith, name:'閉園後の三つの影', difficulty:2, event:true, icon:'wraith',
    targets:[wraith.name], species:'幽霊種 · 毒霧', englishName:'Wraith',
    clearCondition:'1体討伐（ランキングなし）',
    briefing:'毒霧を見た係員が客を避難させ、シネマワールドは昼のうちに臨時閉園した。見回りが残したのは「三つ目の影が戻ったら、白い切れ目を探せ」という無線だけだ。毒霧が園外へ流れ出す前に、オチメガネを討伐してくれ。',
    attacks:Object.values(wraithMoves).map(move=>move.label).join('、'),
    advice:[
      '紫の霧は歩いて離れよう。霧抜きと霧爪突きは予告線の横へ。裏渡りは左右どちらからも来るので、光った着地点を見よう。',
      '赤い円の「影落とし」だけはガード不可。影の外へ走れば着地後に反撃できる。',
      '三界封霧は横薙ぎ、分身を交えた三方向の直線、霧爆発の順。白い切れ目へ抜けたら2.4秒の反撃チャンス。',
      'HPが40％以下になると怒り、三界封霧の間隔が短くなる。技の順番と予告時間は変わらない。',
    ],
  },
  {
    monster:galdhand, name:'道頓堀の黒爪', difficulty:2, event:true, icon:'galdhand',
    targets:[galdhand.name], species:'巨掌獣', englishName:'Galdhand', clearCondition:'1体討伐（ランキングなし）',
    briefing:'街中の川に架かる戎橋で、川面から浮かび上がった巨掌が通行を塞いでいる。黒爪は速く、転がって避けた足元に紫の呪印が残る。掌が紫に光ったら構えろ。衝撃を返せば、手首の紫晶が割れるはずだ。',
    attacks:Object.values(galdhandMoves).map(move=>move.label).join('、'),
    advice:[
      '紫の攻撃をガードすると手首にひびが入る。2回でダウンするので、光る紫晶に反撃しよう。',
      '紫の攻撃を回避でかわすと、着地地点に呪印が出る。円から歩いて離れよう。回避を2回重ねると、次は時間差の二連突き。紫をガードすれば爪の光を1つ消せる。',
      '赤い握り潰しは横へ。巨掌封震は中央の切れ目へ入り、最後の紫の一撃だけを正面で受けよう。',
    ],
  },
  {
    monster: tarunruVariant, name:'星降る檻', difficulty:3, event:true, icon:'tarunru-variant',
    targets:[tarunruVariant.name],
    clearCondition:'1体討伐（ランキングなし）',
    briefing:'大都会の真ん中からの緊急依頼だ。車が途切れた交差点に光る檻が現れ、その直後に空から石が落ちた。住民は避難済みだが、大通りにタルンルソルクの亜種が居座っている。次の落下が起こる前に討伐してくれ。',
    attacks:Object.values(starfallMoves).map(move=>move.label).join('、'),
    advice:[
      '魔弾と光線の直撃で波動拘束。最初の2秒は移動速度が80％落ちて回避不可。その後の8秒は移動速度が35％落ちるが、回避は使える。',
      '猛突進を横にかわしたあとと、隕石の衝撃波が去ったあとが反撃の好機。回転時に橙色に光ったら二周目まで待とう。',
      '光る継ぎ目に通常攻撃を当てると檻に出口が開く。間に合わなければ内周に寄って直撃を避け、次の衝撃波をガードしよう。',
    ],
  },
  {
    monster: kogobonEmperor, name: kogobonEmperor.name, difficulty: 'emperor', icon: 'kogobon',
    attacks: '咆哮、叩きつけ、跳び込み、潮返し、砂喰いの構え、皇鳴・砕き、必殺・鳴神の狩場',
    advice: [
      '平安廃墟で討伐する。主力技は満タンからでも2発で力尽きる。',
      '横回避を繰り返すと潮返しが来る。前を薙いだあとに背後へ抜け、左右の衝撃波が消えたら反撃しよう。',
      '突進は石畳に出る直線を横切って避ける。皇鳴・砕きは短い咆哮のあとに正面を離れよう。',
      'HP35％で一度だけ鳴神の狩場。最初に光った帯を避け、波が消えたらその帯へ戻ると最後の一撃を避けられる。',
    ],
  },
  {
    monster: emperor, name: emperor.name, difficulty: 'emperor', icon: 'tarunru',
    attacks: '腕薙ぎ、潮鳴り震波、返し牙、退路狩り、皇圧三連',
    advice: [
      '空振りを見てすぐ横から攻め続けると、返し牙が来る。半身をひねったら追撃まで待とう。',
      '後ろ回避を繰り返すと、退路に帯状の衝撃波が出る。予告を見たら横か斜め前へ。',
      'HPが半分を切ると皇圧三連。二撃目は一拍遅い。最後の正面叩きつけを横に抜けたら反撃しよう。',
    ],
  },
]

function iconUrl(icon: string) {
  return import.meta.env.BASE_URL + 'icons/' + icon + '.webp'
}

export function questIcons(quest:HuntQuest) {
  return [quest.icon,quest.companionIcon,quest.thirdIcon].flatMap(icon=>icon?[iconUrl(icon)]:[])
}

export function monsterIcon(monster: MonsterData) {
  if (monster.id === veteran.id) return iconUrl(veteranQuest.icon)
  if (monster.id === darkFlare.id || monster.id === darkFlareOnslaught.id) return iconUrl(darkFlareExtraQuest.icon)
  return iconUrl(quests.find(quest => quest.monster.id === monster.id)?.icon ?? monster.id)
}
