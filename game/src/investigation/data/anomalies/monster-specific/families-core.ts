import type { Family } from './schema'
import { circle, fan, form, lane, ring, target } from './geometry'

const cactus = ['attack_01', 'attack_05', 'special_01'] as const
const tarunru = ['rush', 'spin', 'special'] as const
const wings = ['beam', 'spin', 'tornado'] as const
const ko = ['scream', 'jump', 'slam'] as const
const bird = ['shot', 'dive', 'breath'] as const
const raven = ['laser', 'marks', 'charge'] as const

export const coreFamilies = [
  {
    id: 'sabottenanbon', name: 'サボッテンアンボン', source: ['sabottenanbon/battle.ts', 'sabottenanbon/config.ts', 'sabottenanbon/attack_events.json'],
    nativeMechanics: '棘弾の発射口・多層弾幕、怒り時の後退と二種のブレス、頭に怯み補正。狂棘・逆襲は専用プロファイル。',
    targets: ['MON_001', 'MON_001_OVERGROWTH'],
    forms: [form('MON_001', cactus), form('MON_001_OVERGROWTH', cactus)],
    rows: [
      ['open-thorn', '枝割れ棘陣', 'attack-started', .65, '棘弾の照準固定時', '左右の枝からだけ発射し、正面の細い通路を最後まで開ける。', '二股の印を見たら左右に逃げず、中央から頭へ詰める。', '二股の印 · 中央が空く', 'inherit', null, 1, fan(7, 100), 850, 2100, 9000, 1000, ['projectile']],
      ['scorch-pocket', '焼き込み抜け殻', 'attack-started', .55, '怒り中の焼き込みブレス開始時', 'ブレスを左右二つの帯に分け、風下側の予告帯だけが燃える。', '枝が倒れていない側を通り、反対の枝裏から頭を狙う。', '倒れた枝の側に火', 'replace', 25, 1, fan(6, 75), 1100, 2700, 15000, 1300, ['ground', 'protected-route']],
      ['thorn-fuse', '導火の棘枝', 'attack-started', 1, '怒りの必殺の初回', '爆発先を光る側の既存の枝前に限定する。予告中に光る枝へ直接2ヒットで起爆キャンセル、どちらの場合も頭が下がる。', '手が届くなら光る枝を刻み、遠ければ枝の逆側へ走って頭の降下を待つ。', '光る枝を叩け', 'replace', 40, 1, circle(3.2), 1600, 3700, 22000, 1900, ['ground','pressure','major-warning'], { once:true }],
    ],
  },
  {
    id: 'kogobon', name: 'コウゴボン', source: ['kogobon/battle.ts', 'kogobon/emperor-battle.ts', 'kogobon/config.ts', 'kogobon/emperor-config.ts'],
    nativeMechanics: '咆哮・打ちつけ・跳び込み。エンペラーは回避癖、ガード、遠距離弾を読んで分岐し、専用必殺も持つ。',
    targets: ['kogobon','kogobon-emperor'],
    forms: [form('kogobon',ko), form('kogobon-emperor',ko,'本来の必殺・癖読み派生中は混ぜない')],
    rows: [
      ['split-roar', '割れ咆哮', 'attack-started', .7, '咆哮の狙いを固定する時', '真正面に細い切れ目を残し、両側の扇だけで咆哮する。', '二本の扇の間を前に進むと、後ずさりせず反撃できる。', '咆哮が左右に割れる', 'replace', 16, 1, fan(6,120), 950, 2000, 10000, 1100, ['steering']],
      ['bait-mark', '着地踏み返し', 'attack-started', .6, '跳び込みの着地点を固定する時', '旧着地点は空印。実際の着地を走り始めた方向の先へ1回だけずらし、二重線で固定する。', '空印から真後ろに下がらず横へ。二重線が出たら旧着地点へ戻って詰める。', '二重線が本命 · 横へ', 'replace', 30, 1, circle(2.7), 1200, 2800, 14000, 1400, ['steering','ground']],
      ['cracked-fist', '拳跡・空洞化', 'attack-started', .55, '怒り中の通常叩きつけ、復帰可能な地面', '拳の外周だけが割れ、中央に残った拳が引っかかる。通常個体の疲労、皇帝個体の連携割り込みには重ねない。', '拳の内側の無地部分へ早めに入るか外へ。拳が抜けるまで側面から反撃する。', '拳の中央に空洞', 'replace', 37, 1, ring(1.5,4), 1300, 3000, 18000, 2200, ['ground','pressure','major-warning'], { unguardable:true }],
    ],
  },
  {
    id: 'tarunru', name: 'タルンルソルク', source: ['battle.ts','config.ts','emperor/battle.ts','starfell/battle.ts','starfell/config.ts'],
    nativeMechanics: '通常は基本技と潮鳴り震波、皇帝は側面移動と専用連携、亜種は魔弾・迫進波動・破壊できる星牢。',
    targets: ['monster001','tarunru-emperor','tarunru-variant'],
    forms: [form('monster001',tarunru),form('moonlit-tarunru',tarunru),form('tarunru-emperor',tarunru,'皇圧三連・退路狩りの内部段は対象外'),form('tarunru-variant',['rush','spin','meteor'],'星牢の継ぎ目は残す'),form('earth-tarunru-variant',['rush','spin','meteor'],'星牢の継ぎ目は残す')],
    rows: [
      ['curved-charge', '片舵の突進', 'attack-started', .6, '単発突進の初回狙い固定時', '走路を予兆中に一度だけ左右の片側へ折り、折れた二本を表示してから実行する。', '最初の直線だけを見て避けず、折れ曲がりの内側へ早めに退く。', '二本の走路 · 内側へ', 'inherit', null, 1, lane(12,3.2), 1000, 2200, 9000, 1000, ['steering']],
      ['spinner-gap', '尾輪の切れ目', 'attack-started', .6, '通常の回転技開始時', '尾の届く円周を固定された270度だけで一回転させ、背側の90度を最後まで空ける。', '真後ろの三角印へ入り、外へ逃げず次の反撃を近距離で始める。', '背中側に切れ目', 'replace', 23, 1, fan(3.65,270), 900, 1900, 13000, 1300, ['timing','protected-route']],
      ['split-seam', '鳴動の継ぎ目', 'attack-started', 1, '大技の最初の発動。開始位置から安全帯まで通れる時のみ', '通常・皇帝の震波には固定の切れ目を出す。亜種は同じ方角に星牢の壊せる継ぎ目を表示し、既存の破壊処理を維持する。最後の判定が終わると背側へ回り込める。', '通常・皇帝は白い切れ目へ。亜種は光る継ぎ目を壊して外へ出る。どちらも最後の表示が消えてから反撃。', '白線は切れ目 · 星牢は継ぎ目を壊せ', 'inherit', null, 1, fan(13,320), 1400, 3800, 21000, 1800, ['protected-route','pressure','major-warning'], { once:true }],
    ],
  },
  {
    id: 'kouencho', name: 'コウエン鳥', source: ['kouencho/battle.ts','kouencho/config.ts'],
    nativeMechanics: '火弾、急襲、飛び道具、扇ブレス。炎炎は外周炎や残炎と連携が増加。',
    targets: ['kouencho','kouencho-enen'],
    forms: [form('kouencho',bird),form('kouencho-enen',bird,'炎炎の戦闘プロファイルが能力を提供する時だけ'),form('emperor-mr4-enen',bird,'炎炎の既存残炎とは同じ場所・同じ時間に重ねない')],
    rows: [
      ['split-shot', '翼火の分流', 'attack-started', .65, '火炎弾の射線を固定する時', '火炎弾を左右へ分け、予告中央には命中判定を置かない。', '左右ではなく中央の空間を詰めていく。', '二本の火線 · 中央へ', 'replace', 14, 1, lane(18,2), 850, 1700, 10000, 1000, ['projectile']],
      ['landing-lee', '火翼の風下', 'attack-started', .6, '火翼急襲の着地点固定時', '急襲終端の片側にだけ短時間の火の帯が残る。炎炎では既存の同区間の残炎を差し替える。', '着地後まで安全な白い側面へ回り、膨らんだ火から離れる。', '白い片側は燃えない', 'conditional', 20, 1, lane(4,1.8), 1100, 2500, 14000, 1450, ['ground','protected-route']],
      ['breath-backdraft', '逆火の喉', 'attack-started', .55, '怒り中の地上火炎放射、必殺以外', '扇の左右を別順で一回ずつ吐く。予兆中に首へ直接2ヒットすると最後の放射だけ失い、首が下がる。', '白い順番を見て先に燃えた側へ戻るか、近ければ首に連撃する。', '左右の火口 · 首で妨害', 'replace', 38, 2, fan(7,110), 1300, 3300, 18000, 1800, ['timing','pressure','major-warning']],
    ],
  },
  {
    id:'ganmel',name:'ガンベル',source:['ganmel/battle.ts','ganmel/config.ts'],
    nativeMechanics:'回転突進・暴走の折り返し、叩きつけ、魔法軽減と頭ダウン。計画書の3案を採用。',
    targets:['ganmel'],forms:[form('ganmel',['charge','slam','berserk'])],
    rows:[
      ['return-track','折り返し赤線','attack-started',.7,'回転突進の初回進路固定時','通常は一往路の突進を、先に予告した折り返し付きの往復に置き換える。確定後は追尾せず、往復で元技一発分の命中フラグを共有する。','1番線を避けた後、2番線に戻らず曲がり角の内側で待つ。','1 往路 · 2 戻り', 'inherit',null,1,lane(12,2.3),1000,2300,10000,1150,['steering'], { excludes:['tsuiseki'] }],
      ['second-slam','双点叩きつけ','attack-started',.6,'通常叩きつけの予告開始時','最初の着地点とずれた第二着地点を同時に出す。第一着地の650ms後に第二着地。1回の失敗で元技＋追加分が重ならないよう総量を分配。','第二の輪へ逃げない。両方の印の間に空いた脇道から回り込む。','第二着地の輪も外せ','replace',30,2,circle(2.5),1150,2350,13500,1350,['ground','timing'],{excludes:['shindou','rengeki'] }],
      ['exposed-weight','暴走・頭錘露出','attack-ended',1,'暴走を被弾せずに最後までしのいだ直後','既存の疲労に頭部露出を重ねる。露出中に頭へ直接2ヒットで専用の疲労窓を確定。追加攻撃はない。','3本目が確定するまで追わない。止まったら胴ではなく光る頭を狙う。','暴走終了 · 頭の錘が露出','none',0,0,target(2.5),900,3000,21000,2000,['armor','pressure'],{excludes:['tekiou','reiheki'] }],
    ],
  },
  {
    id:'kabamagia',name:'カバマジア',source:['kabamagia/battle.ts','kabamagia/config.ts','kabamagia/earth-waves.ts'],
    nativeMechanics:'泥配置と泥吸収、怒り時の必殺波と疲労。地球編のウェーブは個体ではなく編成。',
    targets:['kabamagia'],forms:[form('kabamagia',['spit','press','wave'],'wave は泥必殺の実行フェーズ')],
    rows:[
      ['mud-channel','泥弾片流れ','attack-started',.65,'泥弾吐きの着弾群確定時','泥弾を左右のどちらかへ寄せ、反対側に乾いた通路を残す。','立ち位置を戻すより、乾いた側を一直線に詰める。','泥のない側を通れ','inherit',null,1,circle(1.6),900,2300,9500,1000,['ground','protected-route']],
      ['mud-bank','泥堤ボディプレス','attack-started',.6,'重圧ボディプレス開始時、近くに活動中の泥がある','泥のある方へ踏み替え、着地時に最寄りの泥を1枚だけ吸い上げてその側へ流す。','乾いた脇へ抜け、泥が消えた元の位置から反撃する。','泥が盛り上がる側に着地','replace',28,1,fan(5,85),1100,2450,13500,1250,['ground','steering']],
      ['drowned-focus','泥魔の空樋','phase-changed',.6,'泥必殺のfocus開始時、乾いた通路を確保できた時','既存の吸い上げ元を一方向に寄せ、その反対を必殺波の切れ目にする。波をしのぐと元の疲労へ移る。','大口を追わず乾いた流路へ走り、波が過ぎてから疲労を殴る。','泥の流れと逆に乾いた道','inherit',null,1,fan(12,305),1500,4400,22000,1900,['ground','protected-route','major-warning'],{unguardable:true}],
    ],
  },
  {
    id:'revotenshi',name:'レボテンシ',source:['revotenshi/battle.ts','revotenshi/variant-battle.ts','revotenshi/veteran-moves.ts'],
    nativeMechanics:'通常・歴戦は翼と光線、分身およびバリア。亜種は分身に依存しない専用AIで翼風圧と双翼地裂。',
    targets:['revotenshi','revotenshi-veteran','revotenshi-variant'],
    forms:[form('revotenshi',wings),form('revotenshi-veteran',wings,'既存バリアの保護中・専用裁き中は発動しない'),form('revotenshi-variant',['wind','sweep','fissure']),form('emperor-mr4-jungle-revotenshi-variant',['wind','sweep','fissure'],'増援とは別の本体スロットのみ'),form('emperor-mr4-heian-revotenshi',wings,'増援・連携予約中は発動しない')],
    rows:[
      ['wing-gap','翼圧の片開き','attack-started',.65,'光線または翼風圧の予告開始時','羽の開いた側を危険域にし、閉じた側には足を踏み込める切れ目を残す。','羽の閉じた側を確認し、その側の外から詰める。','閉じた翼が抜け道','inherit',null,1,fan(9,120),1000,1950,9500,1050,['steering','protected-route']],
      ['turn-pocket','片翼旋回の懐','attack-started',.55,'狂転突撃または片翼なぎ払い開始時','外周の翼だけが当たる軌道と、最後まで残る胴側の小さな空所を表示する。','外へ出るか、胴の白い空所へ入り、止まった片翼を狙う。','胴側に白い空所','replace',27,1,ring(1.6,4.8),1000,2400,15000,1400,['timing','protected-route']],
      ['reverse-current','翼の逆流線','attack-started',.55,'怒り中の反転竜巻または双翼地裂。既存分身の攻撃・召喚中は不可','一つの波を二股へ分け、先端の別れ目から本体へ戻れる固定通路を残す。発動後は翼を地面に着ける。','波に押されて広がる前に中央を抜け、停止した翼を叩く。','二股の間に進め','replace',40,1,fan(11,145),1250,3300,19000,1700,['projectile','pressure','major-warning'],{unguardable:true}],
    ],
  },
  {
    id:'raven',name:'テラキュラーレイヴン',source:['raven/battle.ts','raven/config.ts'],
    nativeMechanics:'双眼光線と刻印、物理部位反応と怒り。エンペラーは専用AIと強化技を使用。',
    targets:['terracular-raven','terracular-raven-emperor'],
    forms:[form('terracular-raven',raven),form('terracular-raven-emperor',raven,'独自の強化技の段には流用しない'),form('emperor-mr4-raven',raven)],
    rows:[
      ['crossed-eyes','双眼の交差点','attack-started',.6,'双眼焼却光線の射線固定時','左右の光線は一定の角度で交差し、プレイヤーを掃いて追い直さない。','十字の先端側へ逃げず、線と線の間を斜めに移動する。','交差点と二つの射線','inherit',null,1,lane(18,.65),1050,2550,11000,1150,['projectile','steering']],
      ['empty-mark','空の邪眼刻印','attack-started',.6,'邪眼刻印の最初の配置時','元の刻印の一つを白抜きの無害印に替え、その印には後続の刻印も置かない。','無印の場所を探し回るより、白抜き印の中で爆発順をやり過ごす。','白抜きの刻印が安全','inherit',null,1,circle(1.8),1100,2900,15000,1350,['ground','protected-route']],
      ['brake-plate','装甲制動の開眼','attack-ended',.7,'装甲突進を被弾せずにやり過ごした時','既存の制動時に側面装甲が開く。光った側へ一度直接当てると開いたまま停止し、元からある皇帝派生をその窓だけ抑止する。','正面の目を急いで狙わず、止まった側面へ回る。','制動した側の装甲が開く','none',0,0,target(3.2),900,2600,18500,1700,['armor','pressure'],{excludes:['tekiou']}],
    ],
  },
] as const satisfies readonly Family[]
