import type { HunterId } from './rankings'
import { quests, mr4ShoreTrioQuest, mr4MakuaQuest, mr4MascuteQuest, mr4EnenQuest, mr4RavenQuest, mr4DokudokuQuest, mr4ShoreDuoQuest, mr4TemplePaperQuest, mr4HeianDuoQuest, mr4JungleWingsQuest, mr4MomimomiEmergency } from './quests'

type Rank = number
export type GuildQuest = {
  id: string
  rank: Rank
  hunt: (typeof quests)[number]
  title: string
  brief: readonly string[]
  recommended?: HunterId
  note: string
  optional?: true
  emergency?: true
  promotion?: Rank
  report?: string
}

function request(rank:Rank, boss:string, title:string, brief:readonly string[], recommended:HunterId|undefined, note:string,
  options:Pick<GuildQuest,'optional'|'emergency'|'promotion'|'report'> & {savedId?:string}={}):GuildQuest {
  const hunt=quests.find(quest=>quest.monster.id===boss && !quest.event)
  if(!hunt) throw new Error(`Unknown guild hunt: ${boss}`)
  const {savedId, ...progression}=options
  return {id:savedId??boss,rank,hunt,title,brief,recommended,note,...progression}
}

const guildQuests: readonly GuildQuest[] = [
  request(1,'kogobon','夜明け前の口止め',[
    '石浜の見回りから。今朝、皇帝の徴税船が来た。兵は浜の籠を一つ残らず空にした。干し魚を隠した家には、明日までに倍の税を納めろと戸口に札を打っていった。',
    '船が去ったあと、浜でコウゴボンが暴れ出した。兵が置いていった赤い箱のそばで、何度も海に向かって吠えている。見回りの仲間が岩場に取り残され、潮が満ち始めた。',
    'コウゴボンを討伐して、仲間を迎えに行けるようにしてほしい。箱に手を出すのはそのあとだ。徴税の役人は、そんな箱は積んでいなかったと言い張っている。',
  ],'greatsword','攻撃3回の後に息切れする。そこを狙おう。',{savedId:'shore-brute'}),
  request(1,'MON_001','税札の下の種',[
    '石浜の網元から。徴税官に網まで没収されたから、明日の飯は浜の畑だけが頼りだ。だが昨夜からサボッテンアンボンが畑への道をふさいでいる。小屋の壁を抜いた棘が、寝床にまで届いた。',
    '畑に向かう道の脇に、帝国の印がついた破れ袋を見つけた。中には、うちの畑で見たこともない大きな種が残っている。徴税官は、畑を守りたければ土地を皇帝に渡せと言ってきた。',
    'サボッテンアンボンを討伐してほしい。畑を取り戻したら、袋は土ごと集会場へ持っていく。ほかの村にも同じものが届いているかもしれない。',
  ],'greatsword','足元に棘が残ったら爆発の範囲外へ。',{savedId:'shore-thorns'}),
  request(1,'monster001','閉ざされた渡し場',[
    '渡し守から。皇帝の布告で表の橋が封鎖された。薬も塩も向こう岸にある。渡し舟なら検問を通らず運べるが、浜の奥にタルンルソルクが居座って、船着き場に近づけない。',
    '昔からここで舟を出しているが、あの獣が浜まで来ることはなかった。この前、帝国の荷車が崖道で横転して、大きな檻が一つ海へ落ちた。空になった馬車だけがその日のうちに引き返した。',
    'タルンルソルクの討伐を頼む。渡し場さえ開けば、今夜は薬を運べる。次の舟には、皇帝が封鎖した村の手紙も乗せたい。',
  ],'greatsword','跳躍プレスの着地点を見て横に避けよう。',{savedId:'shore-emergency'}),
  request(1,'ganmel','誰が槌を起こしたか',[
    '神殿の石工から。古代神殿跡地の参道を、ガンベルが昼も夜も転がっている。ここに避難した家族は井戸へ行けない。昨日、見回りに出た石工の弟子が石垣の向こうで一晩明かした。',
    'ガンベルが動き出す前の晩、帝国の技師が装置を運び込んだ。止め方を聞いたら、実験の記録が取れるまでこちらで持ちこたえろと言われた。技師の机には、別の村の名前も並んでいた。',
    'ガンベルを討伐して参道を開けてほしい。弟子を井戸まで迎えに行く。机の記録が残っていたら、どの村に知らせを出すべきか集会場で確かめよう。',
  ],'greatsword','回転中の頭に攻撃を当てると転倒を狙える。',{savedId:'temple-hammer'}),
  request(1,'kouencho','狼煙の消えた浜',[
    'ギルド受付より緊急連絡。浜の依頼を照らし合わせると、騒ぎの直前に帝国の荷が出入りしていた。徴税官に照会を出した晩、岩場の狼煙台に火が上がり、コウエン鳥が降りてきた。',
    '狼煙番は崖下に隠れている。手元にある船の控えを渡したいが、火の粉で梯子が焼けて帰れないという。次の満潮まで、隠れられる岩場はもたない。',
    'コウエン鳥を討伐し、救助班が降りる時間を作ってほしい。船の控えには、浜から内陸へ送られた荷の行き先が残っているはずだ。',
  ],'flare','炎輪を回避し、低く降りたところを狙おう。',{savedId:'shore-embers',emergency:true,promotion:2}),

  request(2,'revotenshi-variant','羽音の向こうの封印',[
    'ギルドの荷改め役より。船の控えを頼りに神殿へ入った。地下の回廊には帝国の封印がついた檻が並び、荷の番号の代わりに、届け先の村名が焼きつけられていた。',
    '奥の檻の格子が内側から曲がっている。そこから出たレボテンシ亜種が、書庫へ続く通路で翼を広げている。今は石壁がもっているが、衝撃波が来るたびに梁から砂が落ちる。',
    '亜種を討伐して、書庫の入口を確保してほしい。檻の番号と書庫の搬送記録が合えば、獣をどこへ送るつもりだったか分かる。',
  ],'flare','翼風圧の範囲外へ。両翼が地面に刺さったら反撃。',{savedId:'temple-variant'}),
  request(2,'kabamagia','泥に沈む判決書',[
    '平安廃墟に残った元書記から。ここは、税を払えなかった者たちが住処と畑を取り上げられた場所だ。取り立ての判決書を持ち出そうと戻ったが、回廊に流れ込んだ泥が足首まである。',
    '泥は低いところに流れず、カバマジアへ向かって逆流している。皇帝の役人は危険だから立ち入り禁止だと言ったが、去り際に、判決書が全部ふやけるには何日かかると聞き合っていた。',
    'カバマジアを討伐してくれ。書類が読めるうちに持ち帰りたい。そこには没収された土地と、それを受け取った帝国側の名が両方書いてある。',
  ],'flare','泥を踏むと被ダメージが増える。泥の流れを避けよう。',{savedId:'heian-emergency'}),
  request(2,'revotenshi','空を塞ぐ検問',[
    'ギルドの連絡係より。浜の騒ぎを知る二人を安全な宿に移す。ところが道の上をレボテンシが旋回し、荷車が出ると地上まで降りてくる。検問の兵は退いたのに、獣だけが残された。',
    'さきほど先行した荷車から戻ってきた者が、翼が一対だったはずなのに、次に見たときは三方向から羽音がしたと言っている。証人の一人はもう歩けない。荷車で通れる道はここしかない。',
    '分身も含めてレボテンシを討伐してほしい。合図が来るまで証人は隠しておく。通れたら二人の証言を集会場で照合する。',
  ],'flare','障壁が張られたら分身2体へ照準を切り替えよう。',{savedId:'wind-track'}),
  request(2,'MON_001_OVERGROWTH','育てられた狂棘',[
    'ギルドの薬師から。押収した荷の封を開けた。底の二重板に、棘を太くする薬と投与の記録が隠してあった。サボッテンアンボンの名前の横に「狂棘」、その下に「見物人の負傷は問わず」とある。',
    '狂棘個体が現れた場所には、見物人などいない。柵の先には、移住を拒んだ漁師の家が並んでいる。棘がはじけるたびに戸板が裂ける。逃げた家族は浜の小舟の陰で身を寄せている。',
    '狂棘個体を討伐し、家族が家に戻れる道を作ってほしい。記録の薬と現地の棘が一致したら、浜で起きたことを偶然で片づけられなくなる。',
  ],'flare','弾幕を避けた先にも棘の爆発が残る。',{savedId:'shore-overgrowth'}),
  request(2,'terracular-raven','黒翼が刻む住所',[
    '請願書を届けた者より。皇帝への直訴に署名した家の前で、黒い翼の機械が空を一周した。翌朝、父の家の戸口に丸い印が浮かび、戸を開けた途端に石が焼けた。',
    '父は台所の床下に隠れている。機械は留守だと思わせて、しばらくしてから同じ場所に戻ってくる。先の火を消しに出た隣人が、戻ってきた光線に巻き込まれた。',
    'テラキュラーレイヴンを討伐して、父を連れ出してほしい。請願書の控えはまだ手元にある。署名した家と攻撃された家を照らし合わせれば、次に知らせるべき家が分かる。',
  ],'reaper','足元に刻印が出たら光る円から離れよう。'),
  request(2,'tripolitics','平安廃墟の三国会談',[
    '平安廃墟の通訳から。皇帝の徴税船を通すかどうか、三国の使節が集まった。ところが、会談場の扉を開けると、椅子は三つとも空だった。',
    '声がするのは中庭だ。三本脚の獣が、顔を替えるたびに違う国の言葉で停戦を呼びかけている。返事をした護衛の足元に紋章が浮かび、石畳ごと吹き飛んだ。',
    'トリポリティクスを討伐してほしい。中庭を抜けた先の蔵から、使節たちが扉を叩く音が聞こえる。',
  ],'tachi','脚の間に居続けると「拒否権発動」が来る。三色の光が集まったら円の外へ。',{optional:true}),
  request(2,'kouper-toiper','燃やされる勅命',[
    'ギルド受付より緊急連絡。内陸の報告がいくつも届いた。獣の搬送、土地の没収、請願者への報復。照合に必要な帝国の原簿が、今夜、古代神殿跡地の保管庫に残されている。',
    '見張りが交代した直後、コウパートイパーが保管庫の前へ入り、壁に呪紙を貼り始めた。火をつけに来た役人たちは引き上げた。あとは紙蛇が中身ごと吹き飛ばすと踏んでいる。',
    'コウパートイパーの討伐を頼む。原簿が残れば、地方の役人が勝手にやったという言い逃れを潰せる。原簿の最終頁には、山頂の監視施設へ向けた命令があるという。',
  ],'flare','呪紙が付いたら6秒以内に回避を2回。',{emergency:true,promotion:3}),

  request(3,'tarunru-emperor','皇帝の名を借りた獣',[
    'ギルドの斥候より。原簿には、浜を守らせるタルンルソルクの名のあとに「エンペラー」と記されていた。人間の皇帝が、自分の名を選別した獣に与えていたらしい。檻の番人は、そう呼ばなければ鞭を打たれたと言っている。',
    '獣は浜の退路を先にふさぎ、こちらが向きを変えるのを待っていた。海沿いに残した連絡舟を取り戻せなければ、山頂へ向かった斥候から知らせを受け取れない。',
    'タルンルソルクエンペラーを討伐して、浜の退路を開いてほしい。獣の後ろに、帝都の紋が刻まれた荷札がいくつも落ちている。山頂への搬送路を調べる手掛かりになる。',
  ],'greatsword','後ろ回避を繰り返すと退路を狩られる。'),
  request(3,'shikouki','結晶に通う命令',[
    '帝国を抜けた技師から。紫煌機の結晶が明滅する順番を見れば、どの拠点から信号が来るか分かる。今朝、原簿の写しを持ち出したときだけ、すべての結晶が一斉に光った。',
    'こちらを追う命令を受けたのだと思う。何度か石の陰に逃げたが、光線は結晶に当たると曲がってくる。回収係も来るはずだ。私の名は、施設ごと処分する者の欄に載っていた。',
    '紫煌機を討伐して、結晶の脈動を記録させてほしい。山頂からの信号を見分けられれば、帝国がそこで何を監視しているか逆にたどれる。',
  ],'greatsword','光線は結晶で分岐する。紫煌天獄の着地点から離れよう。'),
  request(3,'manbunwaldo','灰を降らせる勅令',[
    '平安廃墟の避難所から。皇帝への追納を拒んだ家々が、今はここで暮らしている。昨夜、帝国の伝令が避難所の場所を確かめて帰った。そのあと空から火が降り、朝には敷石まで凍りついた。',
    'マンブンワルドが、火の手が上がるたびに上空を回る。相手が舞い上がると、置いてきた荷物を拾いに出る者もいる。だが着地した直後の尻尾で、逃げ道がまた崩された。',
    'マンブンワルドの討伐を頼む。村人を別の土地へ逃がして終わりにはできない。同じ命令がほかの避難先へ送られる前に、伝令の落とした勅令の行き先を調べてほしい。',
  ],'reaper','飛翔中は攻撃が通らない。着地を狙おう。'),
  request(3,'kogobon-emperor','帰還兵の証言',[
    '皇帝軍の元護送兵から。平安廃墟で暴れているコウゴボンには「エンペラー」の名がついている。あれが人の逃げ癖を覚えるまで、何度も囚人を逃がしては追わせた。私が檻の鍵を開けた。',
    '原簿には囚人の名前がない。欄外に番号だけが残り、死亡の報告には皇帝の印がある。その印のついた控えを持って逃げた仲間が、廃墟の石畳の下に隠れている。あの獣が上を通るたび、蓋がずれる。',
    'コウゴボン・エンペラーを討伐してくれ。仲間を連れて集会場へ行く。誰が命令を読み上げ、誰が受け取ったかを、二人そろって話す。',
  ],'greatsword','主力技2発で力尽きる。横回避を繰り返さないこと。'),
  request(3,'kouper-raven-duo','二重の証拠隠滅',[
    'ギルドの調査隊より。神殿跡地の床下から原簿の写しを見つけた。山頂の施設に送った獣の数と、帝都へ戻した通信の時刻まで載っている。写しを持って出ようとしたところで、入口と回廊を両方押さえられた。',
    '先に呪紙が壁をはじけさせ、続けて黒翼の光線が退路に走った。こちらが片方を追うと、もう一方が書類を積んだ部屋に寄ってくる。帝国は今度こそ持ち出させる気がない。',
    'コウパートイパーとテラキュラーレイヴンの両方を討伐してほしい。写しを抱えた仲間は別々の柱の陰にいる。二体が倒れたら、全員で書類を外へ運ぶ。',
  ],'flare','呪紙を避けた先でも、別方向からの光線に注意。'),
  request(3,'bird-d','矢文を喰らう影',[
    '平安廃墟の使い番より。山頂へ矢文を送るたびに、同じ矢がこちらの戸板に突き刺さる。昨日はまだ矢の先に、俺が結んだ文が残っていた。',
    '中庭に降りた黒い鳥の胸に、もう一つ顔がある。あいつが口を開けると、火のついた矢まで吸い込まれてしまう。',
    '鳥Dを討伐してくれ。今度は自分の足で文を届ける。門までの十歩だけでも通れるようにしてほしい。',
  ],'tachi','翼が閉じたら懐へ。紫の影は一拍遅れて同じ道を走る。',{optional:true}),
  request(3,'wanda-butterfly-king','嵐の上の監視塔',[
    'ギルド受付より緊急連絡。証言と搬送記録を重ねると、帝国の命令は神の山頂に集まり、そこから各地へ送られていた。塔の入口を守るワンダ・バタフ・キングが、近づく者を嵐で引き戻している。',
    '斥候が拾った通信筒には、皇帝の肉声を聞いたという番人の書き置きがあった。「次の封鎖は余が決める」。返事の宛先には、山頂の名とは別に、山脈の彼方を指す帝都の座標が刻まれている。',
    'ワンダ・バタフ・キングを討伐して、監視塔へ調査隊を通してほしい。塔の記録があれば、次の封鎖をどこに仕掛ける気か分かる。ここから先は、皇帝のいる場所へこちらが足を運ぶ番だ。',
  ],'flare','青緑の影を狙い、必殺技ごとの安全地帯へ。',{
    emergency:true,
    report:'山頂の監視塔を確保した。記録が示した先は山脈の向こう、皇帝がいる帝都。ギルドは次の調査へ斥候を送った。',
    promotion:4,
  }),
  {
    id:'emperor-mr4-shore-trio', rank:4, hunt:mr4ShoreTrioQuest, title:mr4ShoreTrioQuest.name,
    brief:[
      '山頂の監視塔を落とした直後、石浜の見回りから急報が入った。あの徴税船が、灯りを消して最初の浜へ戻ってきたという。',
      '潮が引くと、赤い箱を積んだ小舟の周りに三体が現れた。狂棘のサボッテンアンボン、ウツマニア、そして、かつて船着き場を塞いだコウゴボンと同じ種だ。',
      '三体を討伐して浜を取り戻してくれ。箱を運ばせたのが誰か、船が戻った今なら追えるかもしれない。',
    ],
    note:'三体は狂棘、ウツマニア、コウゴボンの順に出現。人形とつながったウツマニアは攻撃力が上がる。先に人形を壊そう。',
  },{
    id:'emperor-mr4-makua', rank:4, hunt:mr4MakuaQuest, title:mr4MakuaQuest.name,
    brief:[
      '石浜の見回りから。赤い箱を調べるため、夜のうちに小舟を出した。ところが、沖へ向けた灯りに小さなペンギンが寄ってきて、舟の下から波がせり上がった。',
      '引き返そうとした時、月明かりの中であいつの顔が裏返った。手足が伸びて立ち上がると、浜を囲むように氷の壁が立った。舟に乗っていた仲間が、まだ岩陰にいる。',
      'マクア・ペンギンを討伐して、仲間が浜を抜ける道を開けてほしい。次の満潮までに、赤い箱も舟も回収する。',
    ],
    note:'討伐目安は約50秒。通常の主力技は4〜5発、大技は3発、必殺技「暴れ狂う」は2発の直撃で力尽きる。閃光玉はガード、悪魔形態は回避を軸に。',
  },{
    id:'emperor-mr4-mascute',rank:4,hunt:mr4MascuteQuest,title:mr4MascuteQuest.name,
    brief:[
      '石浜の見回りから。氷壁が崩れたあと、ようやく赤い箱を舟から下ろした。だが、月明かりのない岩陰で箱の継ぎ目が紫に光り、運び手のひとりが灯りを落とした。',
      '振り返ると、宙に浮いた二つの手が船着き場を塞いでいた。紫の灯が手の中へ集まるたび、剣にも銃にも姿を変える。岩陰から出た見回りは、まだ一人も戻っていない。',
      'マスキュートを討伐し、救助班を浜へ通してほしい。紫の灯が集まり始めたら逃げ腰になるな。あれが拳を振り下ろす前なら、まだ止められる。',
    ],
    note:'討伐目安は約60秒。強い技は約3発、弱い直撃技は約4発で力尽きる。霊王の拳は溜め中に攻撃して阻止できる。',
  },{
    id:'emperor-mr4-enen',rank:4,hunt:mr4EnenQuest,title:mr4EnenQuest.name,
    brief:[
      'ギルドの荷改め役から。石浜で回収した赤い箱の底に、神殿の旧保管庫を指す荷札が入っていた。明け方に着くと、帝国の兵はもう引き上げたあとだった。',
      '参道の奥に、翼から炎をこぼすコウエン鳥がいる。飛び去ったあとも敷石が燃え続け、保管庫に入った調査員が戻れない。火の輪が来るたび、身を伏せる柱も一本ずつ崩れている。',
      'コウエン鳥〈炎炎〉を討伐し、調査員を連れ戻してほしい。箱に入っていた札が何の荷を指していたか、炎が帳簿へ回る前に確かめる。',
    ],
    note:'討伐目安は約60秒。通常の直撃技は3発、火炎放射と全域炎輪は2発で力尽きる。',
  },{
    id:'emperor-mr4-raven',rank:4,hunt:mr4RavenQuest,title:mr4RavenQuest.name,
    brief:[
      'ギルドの調査班から。神殿の焼け残った帳簿には、皇帝軍が平安の旧都から荷を引き揚げた記録があった。だが最後の一行だけ、引き揚げではなく「監視継続」とある。',
      '今夜、廃墟へ先に入った斥候が石畳に光る刻印を見た。その直後、黒い機体が回廊を横切り、退路の門を焼き落とした。機体を見た元帝国兵は、あれが皇帝直轄のレイヴンだと言っている。',
      'テラキュラーレイヴン・エンペラーを討伐し、斥候を回収してくれ。監視を続ける理由は、あの機体が何度も引き返す旧都の奥にあるはずだ。',
    ],
    note:'討伐目安は約60秒。主力技は直撃3発。黒羽散弾の1枚や邪眼刻印など、弱めの直撃は4発で力尽きる。',
  },{
    id:'emperor-mr4-dokudoku',rank:4,hunt:mr4DokudokuQuest,title:mr4DokudokuQuest.name,
    brief:[
      'ギルドの調査班から。平安廃墟で回収した斥候の地図に、密林を抜ける帝国の旧輸送路が残っていた。道案内を頼んだ一団は、合図の太鼓を鳴らしたきり戻ってこない。',
      '踏み込んだ見回りによると、踏み跡には紫の毒が溜まり、その上から金の粉が降り続いている。粉を払おうと立ち止まったところを、冠の大きい怪鳥が二度も突っ切ったそうだ。',
      'ドクドクコッコーを討伐し、一団の退路を開けてくれ。金の雨が足跡を消し切る前に、こちらから迎えに行く。',
    ],
    note:'討伐目安は約60秒。弱い直撃は4発、通常の直撃は3発、金キックの直撃と金粉吸い込みの爆風は2発で力尽きる。',
  },{
    id:'emperor-mr4-shore-duo',rank:4,hunt:mr4ShoreDuoQuest,title:mr4ShoreDuoQuest.name,
    brief:[
      'ギルドの調査班から。密林で助け出した案内役が、帝国の荷はいつも引き潮に合わせて石浜へ運ばれていたと話した。最初に調べたあの浜だ。波が引いたところに、沖へ紫の光を返す信号台が出ている。',
      '灯りを壊そうと近づいた見回りは、足元から立った霧に道を失った。霧の向こうに落ちた眼鏡のような顔が浮かび、その上を紫煌機の光線が掃いた。満ち潮まで待っても、もう逃げ道はない。',
      'オチメガネと紫煌機を討伐し、見回りを浜から連れ戻してくれ。沖から返事が来る前に、あの紫の信号を止める。'
    ],
    note:'オチメガネを倒すと紫煌機が出現。霧と結晶攻撃にそれぞれ備えよう。',
  },{
    id:'emperor-mr4-temple-paper',rank:4,hunt:mr4TemplePaperQuest,title:mr4TemplePaperQuest.name,
    brief:[
      'ギルドの調査班から。石浜の信号台を止める寸前、沖からの返事が古代神殿へ向けて折り返した。以前は炎に阻まれて見落としたが、保管庫の奥には地下へ続く扉がある。',
      '扉の前にいるコウパートイパーの紙には、帝国の警備印が押されている。紙を一枚剥がしただけで床下から車輪の音がした。先に入った仲間は、警報の鳴る仕掛けが二つあると知らせてきた。',
      'コウパートイパーを倒し、地下への道を確保してくれ。二度の警報で駆けつけるドスπ・na・ポウも、交代で一体ずつ討伐してほしい。'
    ],
    note:'HP70％・30％でコウパーが退避。ドスπ・na・ポウを一体ずつ倒すとコウパーが戻る。',
  },{
    id:'emperor-mr4-heian-duo',rank:4,hunt:mr4HeianDuoQuest,title:mr4HeianDuoQuest.name,
    brief:[
      'ギルドの調査班から。神殿の地下道は平安の旧都までつながっていた。先に出た調査員が、廃墟の石門に古い帝国の印を見つけた。だが印を写し終える前に、門が外から押さえ込まれた。',
      '門を塞いだのはガルドハンドだ。レボテンシも上から見張っている。最初の見回りは光線を横にかわしたが、もう一度同じ方へ逃げたところに竜巻を置かれたそうだ。',
      'レボテンシとガルドハンドを討伐し、地下道に残った調査員を地上へ連れ戻してくれ。石門が潰れる前に帰路を開ける。'
    ],
    note:'レボテンシを倒すとガルドハンドが出現。後者には緊急個体と同じ紫晶の攻略が使える。',
  },{
    id:'emperor-mr4-jungle-wings',rank:4,hunt:mr4JungleWingsQuest,title:mr4JungleWingsQuest.name,
    brief:[
      'ギルドの調査班から。平安廃墟で救出した調査員が、石門の帝国印と同じ印を密林でも見たという。場所は旧輸送路から外れた高台だ。先に入った斥候からは「上を見ろ」とだけ届いた。',
      '梢には銅色の翼が三対。道の正面に下りるのはいつも一体だが、そいつを避けて脇へ走ると、別の一体が木々の間を回ってくる。斥候は根元の割れ目で動けずにいる。',
      'レボテンシ亜種を三体とも討伐し、斥候を回収してくれ。高台の帝国印を調べるのは、それからだ。'
    ],
    note:'レボテンシ亜種3体に1体ずつ挑む。翼風圧の後は上空からの急降下に備えよう。',
  },{
    id:'emperor-mr4-emergency-momimomi',rank:4,hunt:mr4MomimomiEmergency,title:mr4MomimomiEmergency.name,emergency:true as const,
    brief:[
      'ギルド受付より緊急連絡。密林の高台に刻まれた帝国印を調べたところ、あれは目印ではなく、地中の封印を開くためのものだった。先に印を写した斥候が、木々の色が一晩で変わったと知らせてきた。',
      '枯葉は風と逆に舞い上がり、林の奥へ吸い込まれている。そこに立っていたのが、古い記録にある終秋怨神モミモミGだ。調査隊が高台へ戻る道にも、赤い葉が降り始めた。',
      'モミモミGを討伐し、隊を林の外へ通してくれ。高台の印は持ち帰らなくていい。配置を写した地図だけあれば、帝国が何を起こそうとしたか追える。'
    ],
    note:'目安は約100秒。主力技は3発、大技は2発、弱い技も4発ほどで力尽きる。落ち葉の色と安全地帯を見よう。',
    report:'密林の封印跡を確保した。調査隊が持ち帰った地図には、帝国印を結ぶ最後の一本が残っている。',
  },
]

export type GuildStory = {
  id:string
  title:string
  cover?:string
  synopsis:string
  requiredNormalClears?:number
  requiredNormalClearsByRank?:Readonly<Record<number,number>>
  promoteOnEmergency?:true
  quests:readonly GuildQuest[]
}

export const guildStories:readonly GuildStory[] = [{
  id:'emperor-rule',
  title:'皇帝支配編',
  cover:'stories/emperor-rule.webp',
  synopsis:'皇帝の命令で、村の畑も舟も兵に取り上げられた。石浜にまで押し寄せた獣を討伐するうち、ギルドは帝国の荷に共通する印を見つける。各地の依頼を解決し、命令を出した皇帝までの道を開け。',
  requiredNormalClearsByRank:{4:5},
  quests:guildQuests,
},{
  id:'earth-invasion',
  title:'地球侵略編',
  requiredNormalClears:4,
  requiredNormalClearsByRank:{2:1},
  promoteOnEmergency:true,
  synopsis:'何者かが、怪物を封じていたメガネの封印を解いた。怪物たちが地上へあふれ出し、封印が解けた影響で、かつて怪物と戦った一族の末裔である主人公は先祖の力に目覚める。主人公は世界を救うために立ち上がる。',
  quests:[
    request(1,'earth-tarunru-duo','かわいいプロレス',[
      'ゆるキャラっぽいキャラ同士がプロレスしてるとの情報を耳にした',
      'このままだと、うるさいので倒す',
    ],undefined,'タルンルソルクは1体ずつ出現。HPと残り回復薬は次戦に引き継ぐ。',{savedId:'earth_invasion_001'}),
    request(1,'earth-dos-pou','危ない機械',[
      'パイナップルみたいな機械が暴れているとの情報を耳にした',
      'パイナップルは好きだ。でも、暴れるものは嫌いだ',
    ],undefined,'必殺技では電気玉が斜めにもパスされる。線を横に避けるか、受け手を転ばせてパスを止めよう。',{savedId:'earth_invasion_002'}),
    request(1,'earth-wraith','落ちたメガネ',[
      '落ち武者的なものが暴れているとの情報を耳にした',
      'なんか臭いから倒しに行く',
    ],undefined,'影落としはガード不可。広がった赤い円の外へ。三界封霧の最後は白い切れ目に入ろう。',{savedId:'earth_invasion_003'}),
    request(1,'earth-ganmel-trio','憎いハンマー達',[
      'ハンマーの怪物が沢山暴れているとの情報を耳にした',
      '鈍器は危ない。怖いよ。けど、頑張る',
    ],undefined,'ガンベルは通常個体が1体ずつ出現。突進を避けたら頭部を狙おう。',{savedId:'earth_invasion_004'}),
    request(1,'earth-tarunru-variant','短足はかわいい',[
      '紫のゆるキャラ的なものが暴れているとの情報を耳にした',
      '短足にしてきて普通に害悪なので倒しに行きます',
    ],undefined,'波動に当たると足が遅くなる。星牢落としは光る継ぎ目を壊して脱出しよう。',{savedId:'earth_invasion_005'}),
    request(1,'earth-kaba-waves','カバすぎる',[
      '街中の川で、肌色のかばが大量発生してるそうだ。これはカバすぎる、対応に行きます',
    ],undefined,'カバマジアは1体ずつ、全6戦。次の相手が来てもHPや回復薬は戻らない。',{savedId:'earth_invasion_006'}),
    request(1,'earth-utsumania','暗い空',[
      'なんか街が鬱気味との情報を耳にした。',
      '行ってみるとやっぱり怪物がいた',
    ],undefined,'呪縛の糸が人形につながると攻撃力が上がる。先に人形を壊そう。',{savedId:'earth_invasion_007'}),
    request(1,'earth-galdhand','魔の手が迫る',[
      'いつもより強大な反応を検知した',
      'このままだととても恐ろしいことが起きそうから倒しに行きます',
    ],undefined,'紫の攻撃はガードして紫晶にひびを入れよう。',{savedId:'earth_invasion_008',emergency:true}),
    request(2,'kogobon-d-infected','感染する絶望',[
      '遊園地「シネマワールド」の中央広場で、異常なウイルスに感染したコウゴボンが確認された。感染個体は極めて不規則な動きを見せ、攻撃を受けた者にも未知のウイルスが伝染する。体内に現れるD核を利用してウイルスの活動を抑制し、感染個体を討伐せよ。',
    ],undefined,'D核が光ったら全身が有効。45秒以内に抑制しよう。詳しくは図鑑へ。',{savedId:'earth_invasion_009'}),
  ],
}]

const storageKey='megane-hunt-guild-v1'
const defaultKeysRequired=2

export type GuildProgress = { rank: number; cleared: readonly string[] }

function progressKey(story:GuildStory) {
  return story.id===guildStories[0].id?storageKey:`${storageKey}:${story.id}`
}

export function promotionRank(quest:GuildQuest,story:GuildStory) {
  return quest.promotion??(quest.emergency&&story.promoteOnEmergency?quest.rank+1:undefined)
}

export function guildRanks(story:GuildStory) {
  const max=Math.max(1,...story.quests.map(q=>Math.max(q.rank,promotionRank(q,story)??1)))
  return Array.from({length:max},(_,i)=>i+1)
}

export function readGuildProgress(story=guildStories[0]): GuildProgress {
  try {
    const saved=JSON.parse(localStorage.getItem(progressKey(story))??'null')
    if (saved && Number.isSafeInteger(saved.rank) && saved.rank>=1 && Array.isArray(saved.cleared)) {
      const cleared: string[]=saved.cleared.filter((id:unknown)=>typeof id==='string')
      const promotions=story.quests.filter(quest=>cleared.includes(quest.id)).map(quest=>promotionRank(quest,story)??1)
      return {rank:Math.max(Math.min(guildRanks(story).length,saved.rank),...promotions),cleared}
    }
  } catch { /* Start at MR1 when the save is unavailable. */ }
  return {rank:1,cleared:[]}
}

export function keyCompletion(rank:number, progress:GuildProgress, story=guildStories[0]) {
  const keysRequired=story.requiredNormalClearsByRank?.[rank]??story.requiredNormalClears??defaultKeysRequired
  const cleared=story.quests.filter(quest=>quest.rank===rank && !quest.emergency && !quest.optional && progress.cleared.includes(quest.id)).length
  return {cleared:Math.min(cleared,keysRequired),total:keysRequired,complete:cleared>=keysRequired}
}

export function guildQuestAvailable(quest:GuildQuest, progress:GuildProgress, story=guildStories[0]) {
  return quest.rank<=progress.rank &&
    (!quest.emergency || progress.cleared.includes(quest.id) || keyCompletion(quest.rank,progress,story).complete)
}

export function clearGuildQuest(quest:GuildQuest, progress:GuildProgress, story=guildStories[0]) {
  const saved=readGuildProgress(story)
  const updated={
    rank:Math.max(saved.rank,progress.rank,promotionRank(quest,story)??1),
    cleared:[...new Set([...saved.cleared,...progress.cleared,quest.id])],
  }
  try { localStorage.setItem(progressKey(story),JSON.stringify(updated)) } catch { /* Keep progress for this session. */ }
  return updated
}

export type StoryProgress = { emperor:GuildProgress; earth:GuildProgress }

export function storyProgress(current?:GuildStory,progress?:GuildProgress):StoryProgress {
  const [emperor,earth]=guildStories
  const forStory=(story:GuildStory)=>current?.id===story.id && progress?progress:readGuildProgress(story)
  return {emperor:forStory(emperor),earth:forStory(earth)}
}

export function storyEmergencyAppeared(story:GuildStory,progress:GuildProgress) {
  return story.quests.some(quest=>quest.emergency &&
    (progress.cleared.includes(quest.id) || guildQuestAvailable(quest,progress,story)))
}

export function rankTwoKeyCompletion(progress:GuildProgress) {
  return keyCompletion(2,progress)
}

export function rankOneCompletion(progress:GuildProgress) {
  const quests=guildQuests.filter(quest=>quest.rank===1)
  const cleared=quests.filter(quest=>progress.cleared.includes(quest.id)).length
  return {cleared,total:quests.length,complete:cleared===quests.length}
}
