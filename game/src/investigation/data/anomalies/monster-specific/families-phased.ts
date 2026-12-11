import type { Family } from './schema'
import { circle, fan, form, lane, outside, ring, target } from './geometry'

const flare = ['bolt','ember','barrier-released'] as const
const makua = ['beam','spikes','fatigue'] as const
const ghost = ['shot','absorb','fist'] as const
const kokko = ['dust','swap','magnet'] as const
const maple = ['links','beam','hide'] as const

export const phasedFamilies = [
  {
    id:'dark-flare',name:'闇堕ちフレア',source:['dark-flare/battle.ts','dark-flare/config.ts'],
    nativeMechanics:'HP75・50・25%で召喚と無敵バリア。召喚対を倒すまで解除されず、元の段階保護がある。',
    targets:['earth-dark-flare'],forms:[form('earth-dark-flare',flare),form('dark-flare-onslaught',flare)],
    rows:[
      ['forked-bolt','黒魔弾の分岐点','attack-started',.65,'バリア外で黒魔弾を撃つ時','魔弾をゆるい二股に分け、中央に無弾帯を残す。召喚獣には付与しない。','後退し続けず、二股の間で弾を待って前へ抜ける。','黒魔弾の間に白い帯','replace',17,1,lane(12,2),850,1900,10500,1000,['projectile','protected-route']],
      ['ember-refuge','残火の空席','attack-started',.55,'黒残火を置く時、他の召喚獣の大技なし','黒残火の中央に空いた帯を設け、召喚中には開口側へ追加の残火を置かない。','予告が出たら中央の白い線を使い、召喚中はそこから獣の側面へ。','白い空席に残火はない','inherit',null,1,circle(3.2),1050,2750,15500,1400,['ground','protected-route'],{excludes:['bakuretsu','jirai']}],
      ['barrier-fault','封炎の割れ目','phase-changed',1,'最後の召喚対を倒し、通常の条件でバリアが解除された直後','消えるバリアに固定の割れ目を表示。割れ目側から本体を直接一度攻撃できれば、黒炎が漏れて本体が停止する。閾値や召喚順は変更しない。','召喚獣を倒し切り、直後の割れ目が見えた方角から本体へ。','バリア解除 · 白い割れ目','none',0,0,target(3.5),900,3000,22500,1900,['pressure','armor','summon'],{once:true,excludes:['reiheki','saisei']}],
    ],
  },
  {
    id:'makua-penguin',name:'マクア・ペンギン',source:['makua/battle.ts','makua/config.ts'],
    nativeMechanics:'自尊心による過信と反転。ペンギンのガード読み、悪魔の氷障害物、暴走・変身解除・疲労。',
    targets:['makua_penguin'],forms:[form('makua_penguin',makua,'専用AIで動く個体のみ'),form('emperor-mr4-makua',makua,'閃光の行動不能中と海王の裁き中は異変を出さない')],
    rows:[
      ['pride-salvo','過信の挟撃ビーム','attack-started',.65,'ペンギン・過信中のビーム開始、閃光追撃でない','元の三連射後、中央を挟む平行二本の射線を固定して発射。調査強度が上がるほど両側が太くなる。','三連射は横へ。両側の予告で中央の空いた帯に切り返す。','三連射は横、追撃は中央へ','inherit',null,1,lane(30,2),800,3500,10500,1000,['projectile','timing']],
      ['icicle-key','返り道のつらら鍵','attack-started',.60,'悪魔形態のつらら落とし開始。氷牢の占有中は不可','元の移動先予測三連落下に加え、進路に氷の門を作る。高強度では予測落下の円が広がる。','初めに金色の鍵を壊すか門を迂回。足元の落下予告を外しながら通る。','門と落下予告を別々に見ろ','inherit',null,1,circle(2),1200,3150,15500,1450,['ground','protected-route'],{unguardable:true,excludes:['hyouketsu','kekkai']}],
      ['pride-break','逆鱗の自尊心核','phase-changed',1,'暴れ狂う→変身解除→疲労に入った直後','暴走後の核は時限式。直接攻撃で破壊できなければ足元から衝撃輪を放ち、疲労終了後に再び悪魔へ反転。高強度では輪が速く、破壊に必要なダメージも増える。','破壊が間に合わなければ、外に広がる輪を内側に向けて回避。','核を壊すか、輪の内へ回避','replace',22,1,circle(11),800,4000,23000,2000,['pressure','armor'],{once:true}],
    ],
  },
  {
    id:'mascute',name:'マスキュート',source:['mascute/battle.ts','mascute/config.ts'],
    nativeMechanics:'霊装ストックによる上限カット・強化、霊魂吸収を妨害可能、被弾倍数で霊王変形。剣と銃の発動中は被弾拒否。',
    targets:['mascute'],forms:[form('mascute',ghost,'専用AIで動く個体のみ'),form('emperor-mr4-mascute',ghost)],
    rows:[
      ['orbit-shot','交差する霊魂','attack-started',.65,'霊装を消費する強化霊魂散弾の開始時','従来の強化散弾五発を撃ったあと、左右の魂が予告線に沿って狙った位置を挟撃する。高強度では二波の間隔が短くなる。','最初は横へ流し、左右を結ぶ線が出たら前か後ろへ横断。','散弾の後は白線を縦に抜けろ','inherit',null,1,fan(9,130),950,2250,10500,1050,['projectile','timing']],
      ['split-feed','霊装の給魂路','attack-started',.65,'霊魂吸収時、霊装が1以下','吸収中に給魂路とは別の光線が一方向へ薙ぐ。妨害に210ダメージ必要。完成すると霊装が4増える。高強度ほど薙ぎ角が広い。','薙ぎが通った側へ抜けて本体か給魂路を攻撃。正面で攻撃を続けない。','薙ぐ線を越えて給魂を止めろ','inherit',null,1,lane(6,1.15),950,3000,15500,1500,['armor','pressure'],{excludes:['saisei','reiheki']}],
      ['royal-knuckle','霊王拳の掌印','attack-started',.65,'霊王の拳開始時。剣・銃の予約中は不可','拳の溜め中に足元を記憶した掌印が破裂。妨害には240ダメージ必要。失敗すると元の全域攻撃、続いて正面に扇形の拳圧を放つ。','掌印を横へ捨てて拳へ戻る。全域攻撃は妨害で止める。扇は追撃の範囲。','足元の印を捨て、全域拳を止めろ','inherit',null,1,fan(5.5,110),1450,5300,22500,1950,['armor','pressure','major-warning','protected-route'],{unguardable:true,positioningOnly:true}],
    ],
  },
  {
    id:'dokudoku-kokko',name:'ドクドクコッコー',source:['dokudoku/battle.ts','dokudoku/config.ts'],
    nativeMechanics:'金粉と毒、毒の奇跡で状態交換、電磁熟考の吸引、飛行と落下連携。MR4は専用接触値。',
    targets:['dokudoku-kokko'],forms:[form('dokudoku-kokko',kokko,'専用AIで動く個体のみ'),form('emperor-mr4-dokudoku',kokko)],
    rows:[
      ['dust-shelter','金粉の逆風帯','attack-started',.7,'金粉散布の地上波を出す時','予告中の風向きに沿う白帯では元の波も金粉も当たらない。波の進行中は白帯を動かさない。','金粉の輪を追い越そうとせず、白い逆風帯へ横切る。','白帯には金粉が届かない','inherit',null,1,fan(12,300),1100,2400,10500,1000,['ground','protected-route'],{unguardable:true}],
      ['poison-exchange','毒金の片替え','attack-started',.6,'毒の奇跡開始。状態がある時のみ、上空追撃がない','毒または金粉のうち交換対象だけをアイコンで示し、交換の波を跨いだ時だけ反転を行う。既存のスタック変換量は維持。','毒と金粉のどちらを交換するか表示で見て、不要な交換なら白帯に留まる。','交換する方のアイコンを表示','inherit',null,1,ring(1.8,8.5),1250,2600,16000,1350,['control','protected-route'],{excludes:['gekidoku','kansen']}],
      ['broken-magnet','電磁熟考・逆極','attack-started',.55,'怒り中の電磁熟考開始。金キック連携・金粉吸い込みと非重複','片側だけ引力を打ち消す逆極路を表示し、その端にある羽冠側へ直接2ヒットで吸引を中断できる。失敗時の引き寄せと最後の一撃は同時に重ねない。','逆極路を通る。羽冠が近ければ中断、遠ければ路の外端で待つ。','白い逆極路 · 羽冠で中断','replace',41,1,fan(8,135),1500,3300,22000,1750,['control','pressure','protected-route','major-warning'],{unguardable:true,excludes:['kyuuin','juuryoku']}],
    ],
  },
  {
    id:'momimomi-g',name:'モミモミG',source:['momimomi/battle.ts','momimomi/config.ts'],
    nativeMechanics:'既存落ち葉ノード、線接続、転移砲、怨念蓄積、分身。計画書の3案を採用し安全圏半径6mを変更しない。',
    targets:['momimomi_g'],forms:[form('momimomi_g',maple,'専用AIで動く本体のみ'),form('emperor-mr4-momimomi',maple,'MR4で置換される分身版のhideは対象外')],
    rows:[
      ['leaf-order','閉じる落ち葉網','attack-started',.7,'本体の落ち葉の繋がり、旧線が残っておらず空路を確保できる時','時差発火した線が通常より長く残り、1.8秒ごとに再接触可能。横断口は橙色の予告後に閉じ、高強度ほど早く閉じる。','先に横断口を通り抜け、戻らずに線のない区画へ。','横断口は橙になったら閉じる','inherit',null,1,lane(28,1.3),1300,8000,15500,1300,['ground','timing','protected-route'],{unguardable:true,excludes:['danzetsu','kekkai']}],
      ['marked-waypoints','残響モミジ砲','attack-started',.65,'本体のモミジ砲で転移先の列が確定した直後','転移砲が一射増え、二射目以降は直前の射線も再点火。残響の幅は調査強度で増える。','一発目を外したあと、その線へ戻らず、次の線と交差しない区画へ移る。','前の射線にも戻るな','inherit',null,1,lane(65,1.9),1150,4800,15000,1550,['projectile','steering'],{excludes:['tsuiseki','sousha']}],
      ['true-rustle','二重の隠れ葉','attack-started',.7,'本体のいないいない葉。安全域まで通れない時は発動しない','従来の域外衝撃の1.25秒後に中心だけ再爆発。高強度では中心の爆発が広がり、安全な輪が細くなる。','一撃目は本体から6m以内へ。中心の赤い円を抜けて外周で二撃目を待つ。','白輪に入り、赤い中心から離れろ','inherit',null,1,outside(6),1600,8000,23000,1600,['visibility','protected-route','major-warning'],{unguardable:true,positioningOnly:true,excludes:['genwaku','ankoku','bunshin-meikyuu']}],
    ],
  },
] as const satisfies readonly Family[]
