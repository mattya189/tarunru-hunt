const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
 const page=await browser.newPage();page.on('console',m=>console.log(m.text()))
 await page.route('**/sim',route=>route.fulfill({contentType:'text/html',body:'<main id="numbers"></main>'}))
 await page.goto((process.env.HUNT_URL??'http://127.0.0.1:5173')+'/sim')
 await page.evaluate(async ()=>{
 const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword},{UtsumaniaBattle},{utsumania,dollData},{FlareModel},{ReaperModel},{loadMeganesama}]=await Promise.all(['monster-model','hunter','world','fields','effects','config','utsumania/battle','utsumania/config','flare/model','reaper/model','mimic/meganesama'].map(n=>import('/src/'+n+'.ts')))
 const arena=new Arena(fieldFor('FIELD_008'));await arena.prepare()
 const hunter=new HunterModel(),boss=await MonsterModel.load(utsumania),fx=new Effects(),b=new UtsumaniaBattle(boss,hunter,arena,fx,greatsword)
 b.attach(await Promise.all([MonsterModel.load(dollData),MonsterModel.load(dollData)]))
 const [flare,reaper,summons]=await Promise.all([FlareModel.load(),ReaperModel.load(),loadMeganesama()])
 const rng=Math.random
 for(const id of ['greatsword','flare','reaper','prankster','mimic']){
   b.selectHunter(id==='flare'?flare:undefined,id==='reaper'?reaper:undefined,id==='prankster',id==='mimic'?summons:undefined)
   for(const seed of [123,456,789]){
   let seq=seed;Math.random=()=>((seq=(Math.imul(seq,1664525)+1013904223)>>>0)/4294967296)
   b.reset();let oldGuard=false,guard=false,full=false,x=0,z=0
   const keys=new Set(),input={updateGestures(){},cancelGestures(){},clearCombatBuffer(){keys.clear()},take:k=>keys.delete(k),has:k=>keys.has(k),held:k=>k==='guard'?guard:k==='charge'?full:k==='attack'&&keys.has(k),movement:v=>{v.x=-x;v.y=-z},takeChargeCancel:()=>false,takeChargeRelease:()=>false}
   for(let i=0;i<60*175&&!b.outcome;i++){
     keys.clear();guard=false;full=false
     const a=b.active,rem=a?a.start+a.wind-b.elapsed:0
     const dangerous=a&&!a.opened
     const doll=b.dolls.filter(d=>d.hp).sort((u,v)=>u.model.root.position.distanceTo(b.p)-v.model.root.position.distanceTo(b.p))[0]
     const target=doll?.model??boss;b.selectLockTarget(target)
     const pos=target.root.position.clone(),d=b.p.distanceTo(pos),far=id==='flare'?3.5:id==='prankster'?5:1.4
     let flee=false,seek=true
     if(dangerous&&a.id==='surge'){
       const nearest=[...b.safe].sort((u,v)=>b.p.distanceTo(u)-b.p.distanceTo(v))[0];pos.copy(nearest);seek=b.p.distanceTo(pos)>1.3;flee=seek
     }else if(dangerous&&a.id==='leave'&&b.p.distanceTo(b.m)<(b.rage?8.7:7.7)){
       pos.copy(b.p).sub(b.m).setY(0).normalize().multiplyScalar(12).add(b.m);flee=true
     }else seek=d>far
     const dir=pos.sub(b.p).setY(0).normalize();x=seek?dir.x:0;z=seek?dir.z:0
     if(b.hp<75&&b.canDrinkPotion&&(!dangerous||a.id==='diary'||rem>1.6))keys.add('potion')
     if(dangerous&&['sweep','slam','repel','thread','wave'].includes(a.id)&&rem<.34&&rem>-.20){
       guard=true;if(!oldGuard)keys.add('guard')
     }
     if(!flee&&!guard&&(d<far+1||b.playerState==='charge')){
       full=(id==='greatsword'||id==='prankster'||id==='mimic')&&b.pt<(id==='greatsword'?1.14:id==='mimic'?.80:1.12)
       if(id==='mimic'&&b.mimic.canSummon(b.elapsed))keys.add('skill')
       if(id==='flare'&&b.flare.energy>=75)keys.add('charge')
       else if(id==='flare'||id==='reaper')keys.add('attack')
       else keys.add('charge')
       if(id==='reaper'&&b.reaper.ready)keys.add('deathline')
       if(id==='prankster'&&!b.prankster.mark)keys.add('skill')
     }
     oldGuard=guard;b.update(1/60,input,0)
   }
   console.log(JSON.stringify({id,seed,outcome:b.outcome,seconds:+b.elapsed.toFixed(1),hp:b.hp,boss:b.bossHp}))
   }
 }
 Math.random=rng
 })
}finally{await browser.close()}
