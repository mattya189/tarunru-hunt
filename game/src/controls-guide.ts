import type { Action } from './input'

type GuideEntry = {
  label: string
  detail: string
  key?: string
  visual?: Action | 'stick'
  hint?: string
  style?: 'reaper-button'
}
type GuideCategory = { name: string; entries: GuideEntry[] }

const categories: GuideCategory[] = [
  {name:'基本操作', entries:[
    {label:'移動', visual:'stick', key:'WASD / 矢印', detail:'左下のスティックを倒す。倒すほど速く進む。'},
    {label:'視点', key:'マウス', detail:'画面の空いた所を左右にドラッグする。'},
    {label:'回避', visual:'dodge', key:'Space', detail:'移動方向へ避ける。方向入力なしなら後ろへ避ける。'},
    {label:'ガード', visual:'guard', key:'L', detail:'長押しで、どの方向からの攻撃もガードできる（一部の技を除く）。被ダメージが減り、成功ごとに最大スタミナの40％を消費する。使い切ると約1秒間動けなくなる。'},
    {label:'ジャストガード', visual:'guard', key:'L', detail:'被弾直前の0.22秒以内に押す（ミミックは1秒）。1発だけ被ダメージ半減（通常ガード比・最低1）、スタミナ消費10％。外すと0.25秒間は通常ガードのみ。'},
    {label:'回復薬', visual:'potion', hint:'残り5', key:'H', detail:'1戦5回。1.5秒でHPを最大40回復。服用中に被弾すると中断される。'},
    {label:'照準', visual:'lock', key:'Q', detail:'右上の敵アイコンを押すと視点が敵を追う。同じアイコンを押すと解除、別の敵を押すと切り替え。'},
    {label:'一時停止', visual:'pause', key:'Esc / P', detail:'戦闘を止める。ここからも操作方法を開ける。'},
    {label:'操作配置', detail:'タイトルの「操作配置」から、ボタンの位置・大きさや、スティックの感度・位置を調整できる。'},
    {label:'戦闘ゲージ', detail:'緑は自分のHP、黄はスタミナ。モンスター名の横に敵の残りHPが表示される。'},
  ]},
  {name:'大剣', entries:[
    {label:'斬撃', visual:'attack', key:'J', detail:'近くの敵を斬る。続けて押すと最大3連撃。'},
    {label:'溜め斬り', visual:'charge', hint:'長押し', key:'K', detail:'長押しして離すと斬る。最大まで溜めると最も強い。'},
    {label:'踏み込み', visual:'skill', key:'E', detail:'移動入力の方向へ距離を詰めながら斬る。方向入力なしなら正面へ。'},
  ]},
  {name:'魔法使い', entries:[
    {label:'魔弾', visual:'attack', key:'J', detail:'押すと魔弾を撃ち、長押しで連射。近い敵ほど威力が高く、命中でエネルギーが貯まる。'},
    {label:'フレア', visual:'charge', key:'K', detail:'エネルギーを消費し、発動できる最も強いフレアを放つ。'},
    {label:'残火', visual:'skill', key:'E', detail:'元の位置に遅れて爆発する火を残し、入力方向へ跳ぶ。方向入力なしなら後ろへ跳ぶ。'},
  ]},
  {name:'死神', entries:[
    {label:'大鎌', visual:'attack', hint:'長押し吸血', key:'J', detail:'タップで最大3連撃。長押しの「魂啜り」は命中で最大HPの12％を回復する。'},
    {label:'大鎌', visual:'attack', key:'回避 → J', detail:'回避終わりに押すと「影刈り」。回避した方向へ斬り込む。'},
    {label:'血装', visual:'charge', hint:'HP 10%消費', style:'reaper-button', key:'K', detail:'タップで最大HPの10％を消費。4秒間、連撃と影刈りが強くなる。'},
    {label:'血装', visual:'charge', hint:'長押し 死線断ち', style:'reaper-button', key:'K 長押し', detail:'攻撃で魂ゲージを満タンにして長押しすると「死線断ち」。命中でHPを回復する。'},
    {label:'断命の刻印', visual:'mark', hint:'HP 7%消費', key:'R', detail:'HPを7％使って敵に刻印。5秒以内に同じ敵を斬ると最大4段階まで強化。再入力で回収斬り。命中すると追加ダメージとHP回復。'},
    {label:'低HP時の強化', detail:'HP60％未満で威力が上がり、25％以下で最大30％増。'},
  ]},
  {name:'スケベなガキ', entries:[
    {label:'パチンコ', visual:'attack', key:'J', detail:'遠くの敵を狙える。連続で押すと最大3発。爆竹を貼った敵を撃つと起爆する。'},
    {label:'デカ玉撃ち', visual:'charge', hint:'長押し', key:'K', detail:'移動しながら溜められる。最大溜めで爆竹を撃つと大爆発。強化爆竹なら約0.5秒で最大まで溜まる。'},
    {label:'爆竹貼り', visual:'skill', key:'E', detail:'敵に飛び込んで爆竹を貼る。背後からか、ジャスト回避後4秒以内なら強化。ジャスト回避で貼り直しの待ち時間も解消する。'},
  ]},
  {name:'ミミック', entries:[
    {label:'噛みつき', visual:'attack', key:'J', detail:'近くの敵に噛みつく。続けて押すと最大3連撃。'},
    {label:'大噛みつき', visual:'charge', hint:'長押し', key:'K', detail:'長押しして離すと強力な噛みつきを出す。'},
    {label:'ガード', visual:'guard', key:'L', detail:'押してから1秒以内に攻撃を防ぐとジャストガード。召喚ポイントが1〜3貯まる（上限30）。'},
    {label:'メガネ様', visual:'skill', key:'E', detail:'1ポイントで1体召喚。敵を追い、緑は吸収回復、青は高火力、紫は毒。5体出すと8秒間の再使用待ち。'},
  ]},
]

function controlVisual({label,visual,hint,style}:GuideEntry) {
  if(visual==='stick') return '<span class="guide-stick joystick-base" role="img" aria-label="移動"><i></i></span>'
  if(!visual) return label
  const face=visual==='lock' ? `<img src="${import.meta.env.BASE_URL}icons/tarunru-standard.webp" alt="">`
    : visual==='pause' ? '' : visual==='guard' ? 'ガード' : label
  return `<span class="guide-control ${style??''}" data-visual="${visual}" role="img" aria-label="${label}">${face}${hint?`<small>${hint}</small>`:''}</span>`
}

export function mountControlsGuide(panel:HTMLElement) {
  panel.innerHTML=`
    <h2 class="guide-title" tabindex="-1">操作方法</h2>
    <nav class="guide-categories" aria-label="操作方法の分類">
      ${categories.map(({name},index)=>`<button type="button" class="secondary" data-guide-category="${index}">${name}</button>`).join('')}
    </nav>
    <section class="guide-body" aria-label="ボタンと効果" hidden><dl></dl></section>
    <footer class="guide-footer">
      <button type="button" class="secondary" data-cmd="back">戻る</button>
      <button type="button" class="secondary guide-index" hidden>一覧へ</button>
      <a class="guide-credits" href="${import.meta.env.BASE_URL}licenses/ancient-temple.txt" target="_blank" rel="noopener">素材クレジット</a>
      <div class="page-controls" hidden>
        <button type="button" class="secondary">前へ</button>
        <span aria-live="polite"></span>
        <button type="button" class="secondary">次へ</button>
      </div>
    </footer>`
  const title=panel.querySelector<HTMLElement>('.guide-title')!
  const nav=panel.querySelector<HTMLElement>('.guide-categories')!
  const body=panel.querySelector<HTMLElement>('.guide-body')!
  const list=body.querySelector('dl')!
  const back=panel.querySelector<HTMLButtonElement>('[data-cmd="back"]')!
  const indexButton=panel.querySelector<HTMLButtonElement>('.guide-index')!
  const credits=panel.querySelector<HTMLElement>('.guide-credits')!
  const pagination=panel.querySelector<HTMLElement>('.page-controls')!
  const [previous,next]=pagination.querySelectorAll('button')
  const indicator=pagination.querySelector('span')!
  let selected:HTMLButtonElement|undefined
  let rows:HTMLElement[]=[]
  let pages:HTMLElement[][]=[]
  let page=0

  function showPage(index:number) {
    page=index
    for(const row of rows) row.hidden=!pages[page].includes(row)
    previous.disabled=page===0
    next.disabled=page===pages.length-1
    indicator.textContent=`${page+1} / ${pages.length}`
    // Reserve the footer's height even for a single page.
    pagination.style.visibility=pages.length>1?'visible':'hidden'
  }

  function fitPages() {
    if(!rows.length || body.clientHeight===0) return
    const anchor=pages[page]?.[0]
    for(const row of rows) row.hidden=false
    pages=[[]]
    const available=body.clientHeight
    let used=0
    for(const row of rows) {
      const height=row.getBoundingClientRect().height
      let current=pages[pages.length-1]
      if(current.length && used+height>available) {
        current=[]
        pages.push(current)
        used=0
      }
      current.push(row)
      used+=height
    }
    showPage(Math.max(0,pages.findIndex(current=>anchor && current.includes(anchor))))
  }

  nav.addEventListener('click',event=>{
    const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-guide-category]')
    if(!button) return
    selected=button
    const {name,entries}=categories[Number(button.dataset.guideCategory)]
    title.textContent=name
    list.innerHTML=entries.map(entry=>`
      <div class="guide-row">
        <dt>${controlVisual(entry)}${entry.key?`<kbd>${entry.key}</kbd>`:''}</dt>
        <dd>${entry.detail}</dd>
      </div>`).join('')
    rows=Array.from(list.children) as HTMLElement[]
    pages=[]
    page=0
    nav.hidden=back.hidden=credits.hidden=true
    body.hidden=indexButton.hidden=pagination.hidden=false
    fitPages()
    title.focus({preventScroll:true})
  })
  indexButton.addEventListener('click',()=>{
    title.textContent='操作方法'
    body.hidden=indexButton.hidden=pagination.hidden=true
    nav.hidden=back.hidden=credits.hidden=false
    selected?.focus()
  })
  previous.addEventListener('click',()=>showPage(page-1))
  next.addEventListener('click',()=>showPage(page+1))
  const resize=new ResizeObserver(fitPages)
  resize.observe(body)
  return ()=>resize.disconnect()
}
