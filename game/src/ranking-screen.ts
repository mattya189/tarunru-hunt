import { bestClearTime } from './clear-times'
import { listScores, monsterPlayerCounts, rankingTime, type HunterId, type RankingEntry, type RankingEra } from './rankings'

export type RankingBoard = {
  id:string
  name:string
  group:string
  level:string
  icons:readonly string[]
  online:boolean
}
type Category={id:HunterId; label:string}
type RankingSources={scores:typeof listScores; counts:typeof monsterPlayerCounts; best:typeof bestClearTime}

const number=new Intl.NumberFormat('ja-JP')
const sources:RankingSources={scores:listScores,counts:monsterPlayerCounts,best:bestClearTime}

function element<K extends keyof HTMLElementTagNameMap>(tag:K,className:string,text?:string) {
  const node=document.createElement(tag)
  node.className=className
  if(text!==undefined) node.textContent=text
  return node
}
function button(className:string,text:string) {
  const node=element('button',className,text)
  node.type='button'
  return node
}
function questIcon(icons:readonly string[]) {
  const node=element('span','ranking-icon')
  node.classList.toggle('ranking-icon-stack',icons.length>1)
  node.setAttribute('aria-hidden','true')
  for(const src of icons.slice(0,3)) {
    const img=element('img','')
    img.alt=''
    img.src=src
    node.append(img)
  }
  return node
}

function pager(label:string,range=true) {
  const nav=element('nav','ranking-pager')
  nav.setAttribute('aria-label',label)
  const prev=button('ranking-arrow','‹')
  const next=button('ranking-arrow','›')
  prev.setAttribute('aria-label',label+'の前のページ')
  next.setAttribute('aria-label',label+'の次のページ')
  const counter=element('span','ranking-page-number')
  const summary=element('small','ranking-page-range')
  const status=element('div','ranking-page-status')
  status.setAttribute('aria-live','polite')
  if(!range) nav.classList.add('ranking-pager-mini')
  status.append(counter,summary)
  nav.append(prev,status,next)
  return {nav,prev,next,counter,summary}
}

function paginate(
  controls:ReturnType<typeof pager>, total:number, capacity:()=>number,
  render:(start:number,end:number)=>void, unit:string, anchor=0,
) {
  let size=0, start=-1
  function update(index:number, force=false) {
    if(!total) {
      controls.nav.hidden=true
      return
    }
    const nextSize=Math.max(1,capacity())
    const nextStart=Math.floor(Math.min(total-1,Math.max(0,index))/nextSize)*nextSize
    if(!force && size===nextSize && start===nextStart) return
    size=nextSize
    start=nextStart
    const end=Math.min(total,start+size)
    controls.nav.hidden=false
    controls.prev.disabled=start===0
    controls.next.disabled=end===total
    controls.nav.dataset.singlePage=String(total<=size)
    controls.counter.textContent=`${Math.floor(start/size)+1} / ${Math.ceil(total/size)}`
    controls.summary.textContent=`${start+1}–${end}${unit} / 全${total}${unit}`
    render(start,end)
  }
  controls.prev.onclick=()=>update(start-size)
  controls.next.onclick=()=>update(start+size)
  update(anchor,true)
  return {fit:()=>update(start),clear:()=>{
    controls.nav.hidden=true
    controls.prev.onclick=controls.next.onclick=null
  }}
}

function gridCapacity(grid:HTMLElement) {
  const style=getComputedStyle(grid)
  const height=Number.parseFloat(style.gridAutoRows)||32
  const gap=Number.parseFloat(style.rowGap)||0
  const columns=Number(style.getPropertyValue('--ranking-columns'))||1
  return Math.max(1,Math.floor((grid.clientHeight+gap)/(height+gap)))*columns
}

export function mountRankingScreen(
  panel:HTMLElement, catalog:readonly RankingBoard[], categories:readonly Category[],
  hunter:HunterId, onExit:()=>void, direct?:RankingBoard, data= sources,
) {
  let questAnchor=0
  let group=''
  let active:AbortController|undefined
  let observer:ResizeObserver|undefined
  const counts=new Map<RankingEra,ReturnType<typeof monsterPlayerCounts>>()

  function disposeView() {
    active?.abort()
    observer?.disconnect()
  }
  function observe(targets:HTMLElement[],resize:()=>void) {
    observer=new ResizeObserver(resize)
    for(const target of targets) observer.observe(target)
  }
  function shell(view:'quests'|'board', title:string) {
    disposeView()
    const controller=new AbortController()
    active=controller
    const root=element('section','ranking-screen')
    root.dataset.rankingView=view
    const header=element('header','ranking-header')
    const heading=element('div','ranking-heading')
    const kicker=element('div','ranking-kicker',view==='quests'?'MEGANE HUNT / WORLD RECORDS':'WORLD RECORDS / 討伐記録')
    const titleNode=element('h2','',title)
    titleNode.tabIndex=-1
    titleNode.id='ranking-heading'
    root.setAttribute('aria-labelledby',titleNode.id)
    heading.append(kicker,titleNode)
    header.append(heading)
    const stage=element('div','ranking-stage')
    const footer=element('footer','ranking-footer')
    root.append(header,stage,footer)
    panel.replaceChildren(root)
    return {header,heading,titleNode,stage,footer,signal:controller.signal}
  }
  function backButton(label:string, action:()=>void) {
    const back=button('ranking-back',label)
    back.onclick=action
    return back
  }

  function showQuests(focusId?:string) {
    const {header,titleNode,stage,footer}=shell('quests','世界ランキング')
    const groupLabel=element('label','ranking-group')
    groupLabel.append(element('span','','クエストの分類'))
    const groups=element('select','ranking-group-select')
    for(const [id,label] of [['','すべてのクエスト'],...[...new Set(catalog.map(board=>board.group))].map(name=>[name,name])]) {
      groups.append(new Option(label,id,id===group,id===group))
    }
    groupLabel.append(groups)
    header.append(groupLabel)
    const intro=element('div','ranking-quest-intro')
    intro.append(element('strong','','クエスト選択'),element('span','','クエストを選ぶと、その討伐ランキングを表示する。'))
    const grid=element('div','ranking-quest-grid')
    grid.setAttribute('role','group')
    grid.setAttribute('aria-label','クエスト一覧')
    stage.append(intro,grid)
    const controls=pager('クエスト一覧')
    footer.append(backButton('タイトルへ',onExit),controls.nav)
    let state:ReturnType<typeof paginate>
    const refresh=()=>{
      state?.clear()
      const boards=group?catalog.filter(board=>board.group===group):catalog
      state=paginate(controls,boards.length,()=>gridCapacity(grid),(start,end)=>{
        const cards=boards.slice(start,end).map(board=>{
          const card=button('ranking-quest-card','')
          card.dataset.rankingQuest=board.id
          card.title=board.name
          const name=element('span','ranking-quest-name')
          name.append(element('small','',`${board.group} · ${board.level}${board.online?'':' · 端末内'}`),element('strong','',board.name))
          card.append(questIcon(board.icons),name,element('span','ranking-card-arrow','›'))
          card.onclick=()=>{
            questAnchor=boards.indexOf(board)
            showBoard(board,true)
          }
          return card
        })
        grid.replaceChildren(...cards)
      },'件',questAnchor)
    }
    groups.onchange=()=>{
      group=groups.value
      questAnchor=0
      refresh()
    }
    refresh()
    observe([grid],()=>state.fit())
    if(focusId) {
      const card=Array.from(grid.querySelectorAll('button')).find(item=>item.dataset.rankingQuest===focusId)
      const target=card??titleNode
      target.focus({preventScroll:true})
    }
  }

  function showBoard(board:RankingBoard,focus=false) {
    const {header,heading,titleNode,stage,footer,signal}=shell('board',board.name)
    titleNode.title=board.name
    heading.prepend(questIcon(board.icons))
    let era:RankingEra='current',category=hunter
    let request=0
    const eras=element('div','ranking-eras')
    eras.setAttribute('role','group')
    eras.setAttribute('aria-label','ランキングの世代')
    const eraTabs=(['current','legacy'] as const).map(id=>{
      const tab=button('ranking-filter',id==='current'?'新ランキング':'旧ランキング')
      tab.dataset.rankingEra=id
      tab.onclick=()=>{if(era!==id){era=id;load()}}
      return tab
    })
    eras.append(...eraTabs)
    header.append(eras)

    const side=element('aside','ranking-sidebar')
    const meta=element('div','ranking-meta')
    meta.append(element('span','ranking-meta-label',`${board.group} · ${board.level}`))
    const count=element('span','ranking-count')
    count.dataset.rankingCount=''
    const suffix=element('small','ranking-count-suffix',' · 自分を除く')
    suffix.hidden=!board.online
    const countRow=element('div','')
    countRow.append(count,suffix)
    meta.append(countRow)
    const rosterLabel=element('strong','ranking-hunter-label','操作キャラ別')
    const roster=element('div','ranking-hunters')
    roster.setAttribute('role','group')
    roster.setAttribute('aria-label',rosterLabel.textContent!)
    const hunterPager=pager('操作キャラ',false)
    const rosterHeader=element('div','ranking-roster-header')
    rosterHeader.append(rosterLabel,hunterPager.nav)
    side.append(meta,rosterHeader,roster)

    const main=element('div','ranking-board')
    const bar=element('div','ranking-board-bar')
    const context=element('div','ranking-context')
    context.append(element('strong','','討伐タイム'))
    const division=element('span','ranking-division')
    context.append(division)
    const best=element('div','ranking-local')
    best.dataset.rankingLocal=''
    const bestValue=element('strong','','未記録')
    best.append(element('small','','この端末の自己ベスト'),bestValue)
    bar.append(context,best)
    const list=element('div','ranking-list')
    list.id='ranking-list'
    main.append(bar,list)
    stage.append(side,main)
    const controls=pager('順位')
    const rule=element('small','ranking-rule')
    rule.dataset.rankingRule=''
    const footerLeft=element('div','ranking-footer-left')
    footerLeft.append(backButton(direct?'戻る':'クエスト選択へ',direct?onExit:()=>showQuests(board.id)),rule)
    footer.append(footerLeft,controls.nav)

    let scorePage:ReturnType<typeof paginate>|undefined
    const categoryName=()=>categories.find(item=>item.id===category)?.label??category
    function syncTabs() {
      for(const tab of eraTabs) tab.setAttribute('aria-pressed',String(tab.dataset.rankingEra===era))
      for(const tab of roster.querySelectorAll('button')) tab.setAttribute('aria-pressed',String(tab.dataset.rankingHunter===category))
    }
    const hunterPage=paginate(hunterPager,categories.length,()=>gridCapacity(roster),(start,end)=>{
      roster.replaceChildren(...categories.slice(start,end).map(item=>{
        const tab=button('ranking-filter',item.label)
        tab.title=item.label
        tab.dataset.rankingHunter=item.id
        tab.onclick=()=>{if(category!==item.id){category=item.id;load()}}
        return tab
      }))
      syncTabs()
    },'件',Math.max(0,categories.findIndex(item=>item.id===category)))
    const setMessage=(title:string,description?:string)=>{
      const message=element('div','ranking-message')
      message.setAttribute('role','status')
      message.append(element('strong','',title))
      if(description) message.append(element('p','',description))
      list.replaceChildren(message)
      return message
    }
    function scoresTable(scores:RankingEntry[]) {
      const table=element('table','ranking-table')
      table.setAttribute('aria-label','世界ランキング')
      table.innerHTML='<thead><tr><th scope="col">順位</th><th scope="col">プレイヤー</th><th scope="col">討伐タイム</th></tr></thead>'
      const body=table.createTBody()
      const render=(start:number,end:number)=>{
        const rows=[]
        for(let index=start;index<end;index++) {
          const score=scores[index]
          const row=element('tr','')
          const place=row.insertCell()
          place.textContent=String(index+1)
          if(index<3) row.dataset.medal=String(index+1)
          const nickname=row.insertCell()
          nickname.textContent=score.nickname
          nickname.title=score.nickname
          row.insertCell().textContent=rankingTime(score.time_ms)
          rows.push(row)
        }
        body.replaceChildren(...rows)
      }
      render(0,1)
      list.replaceChildren(table)
      scorePage=paginate(controls,scores.length,()=>{
        const rowHeight=body.rows[0]?.getBoundingClientRect().height||1
        const headerHeight=table.tHead?.getBoundingClientRect().height??0
        return Math.floor((list.getBoundingClientRect().height-headerHeight)/rowHeight)
      },render,'位')
    }
    function load() {
      const sequence=++request, season=era, divisionId=category
      const valid=()=>!signal.aborted&&sequence===request
      scorePage?.clear()
      scorePage=undefined
      syncTabs()
      division.textContent=categoryName()
      const time=data.best(board.id,category,era)
      bestValue.textContent=time===undefined?'未記録':rankingTime(time)
      rule.textContent=era==='legacy'?'旧記録の閲覧専用':'一時停止中もタイムを計測'
      if(!board.online) {
        count.textContent='端末内の記録のみ'
        setMessage('端末内ランキング','このクエストは世界ランキング対象外。自己ベストをこの画面で確認できる。')
        return
      }
      count.textContent='集計中…'
      let pending=counts.get(season)
      if(!pending) {
        pending=data.counts(season)
        counts.set(season,pending)
      }
      void pending.then(result=>{
        if(valid()) count.textContent=`挑戦者 ${number.format(result.get(board.id)??0)}人`
      },()=>{
        if(counts.get(season)===pending) counts.delete(season)
        if(valid()) count.textContent='挑戦者数 未取得'
      })
      setMessage('ランキングを読み込み中…')
      void data.scores(board.id,divisionId,season).then(scores=>{
        if(!valid()) return
        if(scores.length) scoresTable(scores)
        else setMessage('討伐記録はまだない','このクエスト・キャラ部門に登録された記録がここに並ぶ。')
      },()=>{
        if(!valid()) return
        const message=setMessage('ランキングに接続できなかった。')
        const retry=button('ranking-back','再読み込み')
        retry.onclick=load
        message.append(retry)
      })
    }
    observe([roster,list],()=>{hunterPage.fit();scorePage?.fit()})
    load()
    if(focus) titleNode.focus({preventScroll:true})
  }

  if(direct) showBoard(direct)
  else showQuests()
  return disposeView
}
