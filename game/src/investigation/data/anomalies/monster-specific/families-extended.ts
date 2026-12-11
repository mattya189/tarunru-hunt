import type { Family } from './schema'
import { circle, fan, form, lane, ring, target } from './geometry'

const mech = ['beam','crystal_summon','dive'] as const
const paper = ['chain','double','leap'] as const
const pou = ['relay','shield','ultimate'] as const
const dolls = ['thread','doll','surge'] as const
const ghosts = ['thrust','ambush','ultimate'] as const
const hand = ['charged','palm','ultimate'] as const

export const extendedFamilies = [
  {
    id:'shikouki',name:'紫煌機',source:['shikouki/battle.ts','shikouki/config.ts'],
    nativeMechanics:'HP段階で形態変化。壊せる結晶、飛翔中の被弾無効、編成によって必殺を無効化。',
    targets:['shikouki'],
    forms:[form('shikouki',mech),form('emperor-mr4-shikouki',mech,'紫煌天獄を必要としない。編成の攻撃許可がある時のみ')],
    rows:[
      ['beam-twin-rail','紫煌二条線','attack-started',.65,'紫煌光線の初回照準固定時','照射を左右に分けて先に両方を予告する。中央の白帯は照射終了まで動かない。','横へ走り切れない時は白い中央へ入り、光が止まったら接近する。','二条線の中央へ','replace',18,1,lane(16,1.4),950,2100,10000,1000,['projectile','protected-route']],
      ['relay-crystal','中継結晶','attack-started',.6,'結晶生成時、既存の結晶を一個以上置ける時','新しく生成する結晶の一つだけが光線の中継点になる。撃ち抜けば予告線を消せる。結晶の個数は増やさない。','一本線の始点になった結晶を先に壊すか、縦線の横へ抜ける。','光った結晶を先に破壊','conditional',25,1,lane(11,1.8),1400,3300,15000,1350,['projectile','ground'],{excludes:['kakushin']}],
      ['dive-grounded','墜翼の着地窓','attack-started',.6,'紫煌天獄以外の飛翔急降下開始時','固定された進路の脇に白い退避線が出る。退避線に入って急降下をやり過ごすと、翼が床に付き接地窓の間は再飛翔しない。','先に白線へ寄って、着地してから次の飛翔までに攻撃をまとめる。','白線に退避 · 着地後に反撃','inherit',null,1,lane(13,3.2),1250,3400,21000,1900,['pressure','major-warning','protected-route']],
    ],
  },
  {
    id:'kouper',name:'コウパートイパー',source:['kouper/battle.ts','kouper/config.ts','emperor-mr4/temple-paper.ts'],
    nativeMechanics:'位置読み連携と蛇行、紙の設置と貼付、HP保護と必殺。MR4寺院は増援と専用ダメージ設定。',
    targets:['kouper-toiper'],forms:[form('kouper-toiper',paper),form('emperor-mr4-temple-kouper',paper,'増援警報とその終了処理中は発動しない')],
    rows:[
      ['skipped-paper','飛び番の呪紙','attack-started',.65,'直線連鎖爆破の列を確定する時','番号順に爆発する列に白い未発火区画を一つ置く。確定した空所を閉じる爆発は出ない。','帯の外に間に合わなければ白い番号なし区画に入り、列の通過を待つ。','番号のない呪紙へ','inherit',null,1,lane(14,3.24),950,2250,10500,1050,['ground','protected-route']],
      ['inside-fold','折り紙の裏拍','attack-started',.58,'左右連続叩きつけ開始時','二撃目だけ折り返し方向が通常と逆になる。最初から二段の向きを別番号で表示。','一撃目の後ろをそのまま追わず、二番の円がない脇へ戻る。','1 の次は逆側に 2','replace',28,2,circle(1.95),1150,2400,15000,1400,['timing','steering']],
      ['ground-seal','逆折れの封紙','attack-started',.55,'単独の飛び込み粉砕開始時、貼り付き紙・増援警報がない時','着地点近くの既存紙1枚を封紙へ差し替える。先に破ると左右の圧着が発生せず、落ちた頭が露出する。','間に合うなら封紙だけ破る。離れているなら円の外へ抜けて着地後を狙う。','封紙を破るか着地円の外へ','conditional',38,1,circle(4),1450,3700,22000,1800,['ground','pressure','major-warning'],{excludes:['shindou','kumotsu']}],
    ],
  },
  {
    id:'manbunwaldo',name:'マンブンワルド',source:['manbunwaldo/battle.ts','manbunwaldo/config.ts'],
    nativeMechanics:'尾の向きと飛翔時の被弾無効、注視と怒り氷属性、遅延する氷結晶。',
    targets:['manbunwaldo'],forms:[form('manbunwaldo',['wave','fracture','reverse'])],
    rows:[
      ['split-tail-wake','尾刃の空波','attack-started',.65,'尾刃三連衝波の予告時','中央を無害な白波にし、二本の実弾だけを左右に固定する。','波の間を左右にまたがず、白波の後ろから尾へ詰める。','中央は白い空波','inherit',null,1,lane(12,1.4),900,1900,9800,1050,['projectile','protected-route']],
      ['frozen-seam','氷結尾刃の継ぎ目','attack-started',.58,'怒り中の遅延爆砕開始時','元の爆砕点を尾先側へ並べ直し、付け根の帯にだけ結晶を置かない。','尾先へ下がるより付け根側を回り、先に尻尾の届く角度を外す。','付け根の帯には結晶がない','inherit',null,1,circle(2.8),1150,2600,15000,1400,['ground','protected-route']],
      ['anchored-tail','着地の錨尾','attack-started',.6,'飛翔反転斬り開始時、次に別の飛翔処理が予約されていない','着地位置と尾刃の軌道を先に出す。着地時に尾先が刺さり、そこへの直接2ヒットで着地の隙を確定する。','印の外にいったん避け、接地が見えたら頭でなく刺さった尾へ。','尾が刺さる地点を確認','inherit',null,1,fan(6,115),1300,3000,18500,1800,['pressure','major-warning']],
    ],
  },
  {
    id:'wanda',name:'ワンダ・バタフ・キング',source:['wanda/battle.ts','wanda/config.ts','summit-trio/battle.ts'],
    nativeMechanics:'高度のある立ち回り、天断光線と引力、HP進行保護、天空崩壊の安全地帯と天皇終焉陣。',
    targets:['wanda-butterfly-king'],forms:[form('wanda-butterfly-king',['cross','beam','dive'],'天空崩壊・天皇終焉陣および味方の大技中は不可')],
    rows:[
      ['open-cross','皇刃・欠け十字','attack-started',.65,'皇刃十字斬開始時','交差する斬線のうち一腕を無害の白線にする。怒りの追加段でも同じ退路を保つ。','白腕に沿って進み、交点を避けて反撃位置へ抜ける。','白い腕に斬撃なし','inherit',null,1,lane(12,1.8),950,2100,10500,1000,['projectile','protected-route']],
      ['light-bridge','天断の光橋','attack-started',.55,'天断光線開始時。必殺の安全地帯が稼働していない','残光の帯を二つに切り、最初の予告から中央の横断点を残す。','残光に沿って走らず、横断点から反対側へ渡る。','残光を横切れる橋','inherit',null,1,lane(16,2.2),1200,3000,15500,1500,['ground','protected-route'],{excludes:['kyuuin','juuryoku']}],
      ['royal-landing','降下の片翼着床','attack-started',.6,'怒り中の超高速降下斬撃、必殺予約なし','既存の降下列を固定。最後の走路の側面を通ると着地先で片翼が地面につき、飛び上がるまで攻撃できる。','最初の一撃後に中央へ戻らず、最後の横逃げ印から着地点へ。','最後の横逃げ印 · 着床を狙え','inherit',null,1,lane(14,3.4),1400,3400,21000,1900,['pressure','major-warning','protected-route']],
    ],
  },
  {
    id:'dos-pou',name:'ドスπ・na・ポウ',source:['dos-pou/battle.ts','dos-pou/config.ts','emperor-mr4/temple-paper.ts'],
    nativeMechanics:'護衛のパス、盾、感電回し。護衛の撃破で盾やパスを崩せる。地球編は二球。',
    targets:['dos-pou'],forms:[form('dos-pou',pou),form('earth-dos-pou',pou,'二球の受け手のうち一方を白い空パスとして表示')],
    rows:[
      ['receiver-slip','受け手の空パス','attack-started',.65,'親分、そこです！の受け手確定時、護衛が生存','渡す相手を一度だけ入れ替え、白い空パスと実球を別の記号で出す。','親分の視線でなく実球線を見て、空パス側から接近する。','点線は空球 · 実線は実球','inherit',null,1,lane(11,1.5),950,2300,10500,1000,['steering','projectile']],
      ['open-shield','親分の片開き盾','attack-started',.65,'生存する盾役の護衛が確定した時','片側の護衛だけが盾を作る。反対側が開き、盾役が倒れれば現行の盾崩しへ遷移。','盾の正面を殴り続けず、開いた方から盾役を狙う。','開いた片側から護衛を狙え','inherit',null,1,fan(4.6,125),1100,2650,15000,1500,['armor','summon']],
      ['called-pass','指名空転のパス','attack-started',.6,'感電回しを準備し、現在の受け手に到達できる時','実球を受ける既存護衛を番号で表示。割り込んで倒せば元のパス失敗へ遷移し、二球版でも反対側の空パスは攻撃しない。','番号の出た護衛に攻撃を集中するか、最後の円から離れる。','数字付きが実球の受け手','inherit',null,1,circle(4.2),1450,3800,22000,2100,['summon','projectile','major-warning'],{excludes:['kumotsu','soukon']}],
    ],
  },
  {
    id:'utsumania',name:'ウツマニア',source:['utsumania/battle.ts','utsumania/config.ts'],
    nativeMechanics:'人形・人形の危険域・糸連結と強化、呪いスタック、ダメージ保護付きの呪いの日記。',
    targets:['utsumania'],forms:[form('utsumania',dolls),form('earth-utsumania',dolls,'地球編の人形・糸補正は維持')],
    rows:[
      ['slack-thread','緩んだ呪縛糸','attack-started',.65,'呪縛の糸の相手が生存、日記予約なし','糸の片側を先に光らせ、離れれば引かれない空所を人形の外側に作る。','糸をまたがず、人形の外側へ回り込む。','緩んだ糸の外へ','inherit',null,1,lane(12,1.25),1000,2150,10500,1050,['control','protected-route']],
      ['doll-shadow','人形の影縫い','attack-ended',.6,'人形作り終了かつ人形が生存、別人形は新規生成しない','人形が動く前に、その既存の危険域を一方向へ寄せる。予告中に人形を倒せば域は発生しない。','新しい人形を先に壊すか、無地の半円から本体へ近づく。','影が伸びた側にだけ人形域','conditional',24,1,fan(11,155),1250,3000,15500,1400,['summon','ground'],{excludes:['soukon','kumotsu']}],
      ['surge-quiet','暴走の綴じ目','attack-started',.6,'呪いの暴走開始時。日記・人形追撃・強制移動が予約されていない','暴走の波を外周と中心側に分け、予告開始から一つだけ同じ角度に静穏帯を置く。元の日記の発動条件と固定ダメージは変更しない。','中央や外周へ闇雲に走らず、白い綴じ目に留まり、沈静後に詰める。','白い綴じ目 · 日記とは別技','replace',42,1,fan(11,300),1500,3600,22000,1900,['control','protected-route','major-warning'],{unguardable:true}],
    ],
  },
  {
    id:'wraith',name:'オチメガネ',source:['wraith/battle.ts','wraith/config.ts','emperor-mr4/shore-duo.ts'],
    nativeMechanics:'霧の持続域、裏渡り・非実体化、三界封霧の複数フェーズ。MR4ペアは組み合わせ制御。',
    targets:['wraith'],forms:[form('wraith',ghosts),form('earth-wraith',ghosts,'地球編の範囲差は既存設定を参照'),form('emperor-mr4-ochimegane',ghosts,'ペアの相方が大技中・発動予約中は使用しない')],
    rows:[
      ['visible-claw','逆光の霧爪','attack-started',.65,'霧爪突きの方向確定時','霧に残る輪郭と別の音の向きで実際の爪のラインを固定する。輪郭は移動しても射線は動かない。','本体を目で追わず、二重に光る線の横へ出る。','霧より手前の二重線が本命','inherit',null,1,lane(7.6,1.95),1000,2100,10000,1050,['visibility','steering']],
      ['anchored-mist','裏渡りの白霧口','attack-started',.60,'裏渡り開始かつ既存の霧が1個以上ある','見せかけの影は元位置に残り、本物の出口だけ輪郭が白くなる。出口は表示後に固定される。','霧の影を追わず、白霧口の脇で実体化を待つ。','白霧口から実体化','inherit',null,1,fan(4.5,95),1100,2400,15500,1450,['visibility','pressure']],
      ['three-seams','三界の通し目','attack-started',.60,'三界封霧の初期予告時、進入可能な通路がある','掃き・射線・破裂を通して一つの経路を避難経路として確保。元の各判定がそこを塞ぐ配置なら異変を見送る。','各段で向きを変えず、白の通し目を終点まで進んでから実体を狙う。','白の通し目が終点まで続く','inherit',null,1,lane(12,2.2),1500,4400,23000,1750,['visibility','protected-route','major-warning'],{excludes:['ankoku','danzetsu']}],
    ],
  },
  {
    id:'galdhand',name:'ガルドハンド',source:['galdhand/battle.ts','galdhand/config.ts','emperor-mr4/heian-duo.ts'],
    nativeMechanics:'時間差爪と呪い床、倒れた時の結晶弱点。地球編と平安ペアで補正・攻撃許可が異なる。',
    targets:['galdhand'],forms:[form('galdhand',hand),form('earth-galdhand',hand),form('emperor-mr4-heian-galdhand',hand,'レボテンシの大技予約と競合する時は不可')],
    rows:[
      ['offset-claws','逆拍の二連杭','attack-started',.65,'時間差二連突きの予告開始時','二本目を左右どちらかにずらし、予告で両方の奥行きを表示。','一撃を回避した方向へ続けて移動せず、二本の杭が交わらない脇へ。','二本目は別の線','inherit',null,1,lane(9.1,2.45),1000,2300,10000,1100,['timing','steering']],
      ['curse-offset','掌印の受け流し','attack-started',.6,'掌落とし開始時、既存呪い床が次に予定される時のみ','落掌側に固まる呪いを現在位置への追尾でなく掌の横に固定し、安全側にゆとりを残す。','掌が落ちた側に残らず、呪い印と逆の白い矢印へ。','掌の横に固定呪い印','conditional',22,1,circle(1.6),1150,2600,14500,1400,['ground','control']],
      ['crystal-drop','巨掌・結晶抜き','attack-started',.6,'単独で巨掌封震開始時、同時の呪い床と相方の大技なし','二段目の手首側に白い退路を作る。そこを通って最後までしのぐと掌が返り、既存ダウンと同じ結晶面を露出する。','一段目で手首側へ抜け、二段目の終わりに爪でなく結晶へ当てる。','白い手首側 · 返った結晶を狙え','inherit',null,1,lane(11.5,4.65),1450,3500,20500,1900,['armor','protected-route','major-warning'],{excludes:['kakushin']}],
    ],
  },
] as const satisfies readonly Family[]
