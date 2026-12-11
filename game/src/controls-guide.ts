import {hunterProfiles} from './hunters/registry'
import type { HunterId } from './rankings'
import overviewUrl from './controls-overview.webp?url'

// [技名, スマホの操作, PCのキー, 効果・条件]
type Row = readonly [name:string, touch:string, key:string, detail:string]
type Section = { label:string; rows:readonly Row[] }
type Category = { name:string; tip:string; sections:readonly Section[] }
type CategoryId = HunterId | 'general'
const basic = (rows:readonly Row[]):Section => ({label:'基本技',rows})
const branches = (rows:readonly Row[]):Section => ({label:'派生技',rows})

const categories:Record<CategoryId,Category> = {
  general:{name:'基本操作',tip:'「→」は順番に押す。派生は、技ボタンの名前が変わるか、縁が光ったときが目印。',sections:[
    {label:'移動・視点',rows:[
      ['移動','左下スティック','WASD / 矢印','倒した方向へ移動。倒し具合で速さが変わる。'],
      ['視点','画面の空いた所を左右にドラッグ','マウスでドラッグ','左右に視点を回す。'],
      ['照準','右上の敵アイコン','Q','敵を追う。別の敵アイコンで切り替え、同じアイコンで解除。'],
      ['回避','回避','Space','移動入力の方向へ避ける。無入力なら後ろへ。'],
    ]},
    {label:'防御・設定',rows:[
      ['ガード','ガードを長押し','L 長押し','全方向を防ぐ（一部の技を除く）。成功ごとに最大スタミナの40％を消費。'],
      ['ジャストガード','当たる直前にガード','L','通常は被弾の0.22秒以内、ミミックは1秒以内。通常ガードより被ダメージとスタミナ消費が少ない。'],
      ['回復薬','回復薬','H','1戦5回。1.5秒でHPを最大40回復する。服用中の被弾で中断。'],
      ['一時停止・配置','右上の一時停止','Esc / P','一時停止から操作方法を開ける。タイトルの「操作配置」でボタンの位置や大きさを変更。'],
    ]},
  ]},
  greatsword:{name:'大剣',tip:'短い隙は斬撃、長い隙は溜め斬り。多くの派生は動作終了後0.60秒まで。',sections:[
    basic([
      ['斬撃','斬撃を連続で押す','J','最大3連撃。'],
      ['溜め斬り','溜め斬りを長押し → 離す','K 長押し','最大まで溜めると高威力。'],
      ['踏み込み斬り','踏み込み','E','移動方向へ間合いを詰めて斬る。無入力なら正面。'],
      ['反撃斬り','反撃斬り','R','構えが出てからガード可能な一撃を受けると反撃。'],
    ]),
    branches([
      ['連携溜め斬り','斬撃か追撃斬り → 溜め斬りを長押し','J → K 長押し','最大0.95秒で溜まる。離して斬る。'],
      ['旋回斬り','斬撃 → 踏み込み','J → E','スティックの左右で軌道を選び、前を広く薙ぐ。'],
      ['受け流し斬り','斬撃 → 反撃斬り','J → R','通常の反撃斬りより早く構える。'],
      ['追撃斬り','踏み込み斬りか旋回斬り → 斬撃','E → J','すぐに斬り返す。さらに溜め技にもつなげられる。'],
      ['突進溜め斬り','踏み込み斬りか旋回斬り → 溜め斬りを長押し','E → K 長押し','着地から素早く溜める。最大0.95秒。'],
      ['引き戻し斬り','最大溜めで振り下ろす → 斬撃','K 最大溜め → J','大剣を低い位置から斬り上げる。'],
      ['剛刃反撃','ジャストガード成功 → 反撃斬り','L 成功 → R','成功後0.80秒以内。構え直さず反撃する。'],
      ['回避斬り','回避の終わり → 斬撃','Space → J','回避終了後0.65秒以内に横薙ぎ。'],
    ]),
  ]},
  flare:{name:'フレア（魔法使い）',tip:'魔弾を長押し中は通常技。離すと最後の魔弾から派生できる。',sections:[
    basic([
      ['魔弾','魔弾を押す／長押しで連射','J','近いほど強く、命中でエネルギーが貯まる。'],
      ['フレア','フレア','K','エネルギー75／180／300でⅠ／Ⅱ／Ⅲ。出せる最上位の魔法を放つ。'],
      ['残火跳び','残火','E','移動入力の方向へ跳び、元の位置に爆発を残す。無入力なら後ろ。'],
      ['集火弾','集火弾','F','大きな火球を撃つ。命中でエネルギー15回収。再使用8.5秒。'],
    ]),
    branches([
      ['速詠フレア','魔弾が出たら指を離す → フレア','J を離す → K','最後の魔弾の動作終了後0.60秒まで。詠唱は短く、範囲は狭い。威力は同段階のフレアの75％。'],
      ['交差残火','魔弾が出たら指を離す → 残火','J を離す → E','同じ受付中に入力。跳んで通った道を爆発させる。'],
      ['連火弾','魔弾が出たら指を離す → 集火弾','J を離す → F','同じ受付中に入力。2発撃つ。複数を照準すると撃ち分けられる。'],
    ]),
  ]},
  reaper:{name:'死神',tip:'HPを使って強化し、大鎌の長押しで回復。命中からの派生は硬直明け0.60秒まで。',sections:[
    basic([
      ['大鎌／魂啜り','大鎌を連打／長押し','J','連打は最大3連撃。長押しの魂啜りは命中で最大HPの12％回復。'],
      ['血装','血装を短く押す','K タップ','最大HPの8％を消費し、4秒間、通常斬りと影刈りを強化。'],
      ['断命の刻印','断命の刻印 → 同じ敵を斬る → 再入力','R → J → R','最大HPの7％で刻印。同じ敵に当てて段階を上げ、5秒以内に回収する。'],
      ['死線断ち','魂100で死線断ち、または血装を長押し','E / K 長押し','魂ゲージを使った強攻撃。命中でHP回復。'],
    ]),
    branches([
      ['影刈り','回避の終わり → 大鎌','Space → J','回避方向へ斬り込む。'],
      ['血鎌斬り','通常斬りを当てる → 血装を短く押す','J 命中 → K タップ','血装を発動しながら前を薙ぐ。血装中は再発動不可。'],
      ['追命刻印','通常斬りを当てる → 断命の刻印','J 命中 → R','命中した敵に追撃し、当たると刻印。'],
      ['魂葬刈り','刻印の敵に通常3段目を当てる → 断命の刻印','J 3段目命中 → R','刻印を回収。段階が高いほどダメージと回復量が増す。'],
      ['影縫い','影刈りを当てる → 断命の刻印','Space → J 命中 → R','踏み込んで斬り上げ、刻印を付ける。'],
      ['冥界断ち','魂100で通常3段目を当てる → 死線断ち','J 3段目命中 → E','斜めに斬り上げ、命中で最大HPの10％回復。血装は不要。'],
    ]),
  ]},
  prankster:{name:'スケベなガキ',tip:'爆竹を貼ってから最大溜めのデカ玉で大爆発。',sections:[
    basic([
      ['パチンコ','パチンコを押す','J','最大3連射。爆竹を貼った敵に当てると起爆する。'],
      ['デカ玉撃ち','デカ玉撃ちを長押し → 離す','K 長押し','移動しながら溜められる。最大溜めで爆竹を撃つと大爆発。'],
      ['爆竹貼り','爆竹貼り','E','敵に飛び込んで爆竹を貼る。背後かジャスト回避後4秒以内なら強化。'],
      ['ばら撒き弾','ばら撒き弾','R','扇状に5発。派生と再使用4.5秒を共有。'],
    ]),
    branches([
      ['早引きデカ玉','パチンコ発射 → デカ玉撃ちを長押し','J → K 長押し','いつもより短い時間で最大まで溜まる。'],
      ['横入り爆竹','パチンコ発射 → 爆竹貼り','J → E','横から回り込んで貼る。スティックの左右で方向を選ぶ。'],
      ['速射三連弾','パチンコ発射 → ばら撒き弾','J → R','正面に素早く3発撃つ。'],
      ['すれ違い撃ち','回避の終わり → ばら撒き弾','Space → R','回避終了後0.65秒以内。すれ違いざまに2発撃つ。'],
      ['即起爆散弾','爆竹を貼る → ばら撒き弾','E 成功 → R','飛び退きながら散弾で即起爆する。'],
      ['デカ玉起爆','爆竹を貼る → デカ玉撃ちを長押し','E 成功 → K 長押し','最大まで溜め、貼った敵を撃って大爆発。強化爆竹なら早く溜まる。'],
    ]),
  ]},
  mimic:{name:'ミミック',tip:'ジャストガードで召喚ポイントを貯めて「メガネ様」。',sections:[
    basic([
      ['噛みつき','噛みつきを連続で押す','J','最大3連撃。'],
      ['大噛みつき','大噛みつきを長押し → 離す','K 長押し','溜めて強く噛む。'],
      ['ガード','被弾直前にガード','L','押して1秒以内に防ぐとジャストガード。召喚ポイントが1〜3増える。'],
      ['メガネ様','メガネ様','E','1ポイントで1体召喚。5体出すと8秒待つ。緑は吸収回復、青は高火力、紫は毒。'],
      ['飛び噛み','飛び噛み','R','正面へ飛びかかる。Rの全派生と再使用7秒を共有。'],
    ]),
    branches([
      ['連続噛み','噛みつき命中 → 大噛みつきを短く押す','J 命中 → K タップ','2回噛む。0.18秒以上押すと溜め技になる。'],
      ['追撃召喚','噛みつき命中 → メガネ様','J 命中 → E','すばやく召喚する。'],
      ['強襲召喚','大噛みつき命中 → メガネ様','K 命中 → E','初速の速いメガネ様を召喚する。'],
      ['即応召喚','ジャストガード成功 → ガードを離す → メガネ様','L 成功・離す → E','ガード直後から素早く召喚する。'],
      ['巻き込み噛み','噛みつき命中 → 飛び噛み','J 命中 → R','前方を広く噛み薙ぐ。'],
      ['潜り噛み','回避の終わり → 飛び噛み','Space → R','回避終了後0.65秒以内。低く飛び込んで噛む。'],
      ['怨返し','ジャストガード成功 → ガードを離す → 飛び噛み','L 成功・離す → R','成功後0.80秒以内に強い噛みつきで反撃。'],
    ]),
  ]},
  sniper:{name:'スナイパー',tip:'敵から6〜8mが適正。大きな隙だけ見極めショットを溜める。',sections:[
    basic([
      ['速射','速射','J','適正距離で基礎威力34。発射後0.8秒は各固有技に派生できる。'],
      ['見極めショット','見極めショットを長押し → 離す','K 長押し','最大3秒で必中。構え中は移動・ガード・通常回避不可。'],
      ['手動装填','見極めショットの発射後、同じボタンをタップ','K タップ','0.7秒で装填。次の発射までの待機時間は溜め量で変わる。'],
      ['仕切り直し','仕切り直し','E','移動方向へ退避。構え中なら現在威力の半分で撃ち、溜めを70ポイント消費。'],
      ['弱点解析','弱点解析','F','照準中の1体を解析。途中溜めの命中率が8秒間、10ポイント上がる。'],
    ]),
    branches([
      ['連携照準','速射 → 見極めショットを長押し','J → K 長押し','途中溜めの命中率が5ポイント上がる。弱点解析とは高い方が適用される。'],
      ['再照準','仕切り直しの終了 → 見極めショットを長押し','E → K 長押し','終了後0.8秒以内。残った溜めを引き継ぐ。'],
      ['反動ステップ','速射 → 仕切り直し','J → E','追加の一発を撃って距離を取る。'],
      ['観測弾','速射 → 弱点解析','J → F','弾が当たった敵に解析を付ける。'],
      ['回避離脱','回避の終わり → 仕切り直し','Space → E','0.8秒以内に入力。通常より遠くへ退避する。'],
      ['回避観測','回避の終わり → 弱点解析','Space → F','0.8秒以内に入力。短い動作で解析する。'],
    ]),
  ]},
  naganotama:{name:'長野玉',tip:'劇毒は長押し中に追従。指を離すとその場所に残る。',sections:[
    basic([
      ['眼鏡光線','眼鏡光線を長押し → 離す','J 長押し','溜めて直線に撃つ。発射後は次の固有技を1件先行入力できる。'],
      ['劇毒フィールド','劇毒を0.7秒長押し','E 長押し','毒の範囲を展開。長押し中は追従し、離すと固定。最後に爆発する。'],
      ['毒玉射出','毒玉','K','前方へ毒玉を撃つ。'],
      ['毒素凝縮','凝縮','R','周囲の毒素を弾けさせる。'],
    ]),
    branches([
      ['毒光追撃','眼鏡光線の発射 → 毒玉','J 発射 → K','毒玉を2連射する。'],
      ['毒線破裂','眼鏡光線の発射 → 凝縮','J 発射 → R','前方に直線状の毒攻撃を放つ。'],
      ['反転毒弾','回避の終わり → 毒玉','Space → K','避けた直後に撃ち返す。'],
      ['毒返し／劇毒反発','ジャストガード成功 → 毒玉／凝縮','L 成功 → K / R','毒玉は毒返し。凝縮は周囲へ広い反撃。'],
      ['毒玉凝縮','毒玉が当たる → 凝縮','K 命中 → R','命中した敵を1秒以内に遠隔爆破する。'],
      ['劇毒拡散弾','フィールド展開中 → 毒玉','E 展開中 → K','フィールドを固定し、広がる毒弾を放つ。'],
      ['劇毒大凝縮','フィールド展開中 → 凝縮','E 展開中 → R','設置地点でフィールドを早めに爆発させる。'],
      ['毒噴きステップ','フィールド追従中 → 回避','E 長押し中 → Space','追従中に1回だけ毒を噴きながらステップ。'],
    ]),
  ]},
  tachi:{name:'太刀',tip:'通常斬りの命中と見切り成功で剣気を貯め、60で断月斬。',sections:[
    basic([
      ['三連斬り','三連斬りを続けてタップ','J','横斬り → 斬り上げ → 踏み込み斬り。命中で剣気が貯まる。'],
      ['見切り斬り','被弾直前に見切り','E','構え中に攻撃を受けると反撃して剣気＋30。失敗すると隙ができる。'],
      ['断月斬','剣気60以上で断月斬','K','剣気を60消費して3連斬り。派生でも60消費する。'],
      ['飛翔斬り','飛翔斬り','R','前に飛び込んで2回斬る。Rの派生と再使用7秒を共有。'],
    ]),
    branches([
      ['連月斬','三連斬りの3段目 → 断月斬','J 3段目 → K','剣気60以上で2連斬りに変化。'],
      ['返し断月斬','見切り成功後の反撃斬り → 断月斬','E 成功 → K','剣気60以上で3連の追撃。'],
      ['旋花斬','通常斬りの直後 → 飛翔斬り','J → R','その場で回転して周囲を斬る。'],
      ['散花離脱斬','断月系の技の直後 → 飛翔斬り','K → R','斬りながら後ろへ離れる。連月斬・返し断月斬からも出る。'],
      ['抜刀一閃','回避の終わり → 三連斬り','Space → J','回避終了後0.65秒以内。踏み込みながら一閃する。'],
    ]),
  ]},
}

const order:readonly CategoryId[]=['general','greatsword','flare','reaper','prankster','mimic','sniper','naganotama','tachi']

export function mountControlsGuide(panel:HTMLElement, initial?:HunterId, imageUrl = overviewUrl) {
  panel.innerHTML=`
    <header class="guide-header">
      <div><h2 class="guide-title" tabindex="-1">操作方法</h2><p class="guide-tip">キャラを選ぶと、基本技と派生技を確認できる。</p></div>
      <button type="button" class="guide-preview" aria-haspopup="dialog" aria-label="戦闘画面の見本を拡大">
        <img src="${imageUrl}" alt=""><span>＋ 拡大</span>
      </button>
    </header>
    <nav class="guide-categories" aria-label="操作ガイドの一覧">
      ${order.map(id=>`<button type="button" class="secondary" data-guide-category="${id}">${categories[id].name}</button>`).join('')}
    </nav>
    <section class="guide-body" aria-label="技と操作手順" hidden>
      <h3 class="guide-section"></h3><dl class="guide-rows"></dl>
    </section>
    <footer class="guide-footer">
      <button type="button" class="secondary" data-cmd="back">戻る</button>
      <button type="button" class="secondary guide-index" hidden>キャラ一覧</button>
      <a class="guide-credits" href="${import.meta.env.BASE_URL}licenses/ancient-temple.txt" target="_blank" rel="noopener">素材クレジット</a>
      <div class="guide-pager" hidden>
        <button type="button" class="secondary" aria-label="前のページ">&lt;</button>
        <span aria-live="polite"></span>
        <button type="button" class="secondary" aria-label="次のページ">&gt;</button>
      </div>
    </footer>
    <dialog class="guide-image" aria-label="戦闘画面の見本">
      <img src="${imageUrl}" alt="横画面の戦闘例。左下に移動スティック、右に攻撃や固有技のボタン、右上に敵の照準と一時停止。">
      <form method="dialog"><button type="submit" class="secondary">閉じる</button></form>
    </dialog>`
  const query = <T extends HTMLElement>(selector:string)=>panel.querySelector<T>(selector)!
  const title=query<HTMLHeadingElement>('.guide-title')
  const tip=query('.guide-tip')
  const nav=query<HTMLElement>('.guide-categories')
  const body=query<HTMLElement>('.guide-body')
  const heading=query<HTMLHeadingElement>('.guide-section')
  const list=query<HTMLDListElement>('.guide-rows')
  const indexButton=query<HTMLButtonElement>('.guide-index')
  const credits=query('.guide-credits')
  const pagination=query<HTMLElement>('.guide-pager')
  const [previous,next]=pagination.querySelectorAll('button')
  const indicator=pagination.querySelector('span')!
  const preview=query<HTMLButtonElement>('.guide-preview')
  const dialog=query<HTMLDialogElement>('.guide-image')
  let selected:CategoryId|undefined
  let groups:{label:string; rows:HTMLElement[]}[]=[]
  let pages:typeof groups=[]
  let page=0

  function showPage(index:number) {
    if(!pages.length) return
    page=Math.max(0,Math.min(index,pages.length-1))
    const current=pages[page]
    heading.textContent=current.label
    const visible=new Set(current.rows)
    for(const group of groups) for(const row of group.rows) row.hidden=!visible.has(row)
    previous.disabled=page===0
    next.disabled=page===pages.length-1
    indicator.textContent=`${page+1} / ${pages.length}`
    indicator.setAttribute('aria-label',`${page+1}ページ目、全${pages.length}ページ`)
  }

  function fitPages() {
    if(!groups.length || !body.clientHeight) return
    const anchor=pages[page]?.rows[0]
    const available=list.clientHeight
    pages=[]
    if(!available) return
    for(const {label,rows} of groups) {
      let current:HTMLElement[]=[]
      let used=0
      for(const row of rows) {
        row.hidden=false
        const height=row.offsetHeight
        if(current.length && used+height>available) {
          pages.push({label,rows:current})
          current=[];used=0
        }
        current.push(row);used+=height
      }
      if(current.length) pages.push({label,rows:current})
    }
    showPage(Math.max(0,pages.findIndex(({rows})=>anchor!==undefined && rows.includes(anchor))))
  }

  function open(id:CategoryId) {
    selected=id
    const profile=hunterProfiles[id]
    const {name,tip:note,sections}=categories[id]??(profile?{name:profile.name,tip:profile.trait,sections:[basic([['基本操作',profile.controls,'',profile.trait]])]}:categories.general)
    title.textContent=name
    tip.textContent=note
    nav.hidden=credits.hidden=true
    body.hidden=indexButton.hidden=pagination.hidden=false
    list.replaceChildren()
    groups=sections.map(({label,rows})=>({label,rows:rows.map(([name,touch,key,detail])=>{
      const row=document.createElement('div')
      row.className='guide-row'
      row.innerHTML=`<dt>${name}</dt><dd><div class="guide-input"><strong>${touch}</strong><kbd>${key}</kbd></div><div>${detail}</div></dd>`
      list.append(row)
      return row
    })}))
    pages=[]
    page=0
    fitPages()
    title.focus({preventScroll:true})
  }

  nav.addEventListener('click',event=>{
    const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-guide-category]')
    if(button) open(button.dataset.guideCategory as CategoryId)
  })
  indexButton.addEventListener('click',()=>{
    title.textContent='操作方法'
    tip.textContent='キャラを選ぶと、基本技と派生技を確認できる。'
    body.hidden=pagination.hidden=indexButton.hidden=true
    nav.hidden=credits.hidden=false
    nav.querySelector<HTMLButtonElement>(`[data-guide-category="${selected}"]`)?.focus({preventScroll:true})
  })
  previous.addEventListener('click',()=>showPage(page-1))
  next.addEventListener('click',()=>showPage(page+1))
  const onKey=(event:KeyboardEvent)=>{
    if(body.hidden || dialog.open || (event.key!=='ArrowLeft' && event.key!=='ArrowRight')) return
    event.preventDefault()
    showPage(page+(event.key==='ArrowLeft'?-1:1))
  }
  window.addEventListener('keydown',onKey)
  preview.addEventListener('click',()=>dialog.showModal())
  preview.querySelector('img')!.addEventListener('error',()=>{preview.hidden=true})
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()})
  // The global combat keyboard handler consumes Escape, so handle it at the dialog first.
  dialog.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dialog.close()}
  })
  const resize=new ResizeObserver(fitPages)
  resize.observe(list)
  if(initial) open(initial)
  else title.focus({preventScroll:true})
  return ()=>{resize.disconnect();window.removeEventListener('keydown',onKey)}
}
