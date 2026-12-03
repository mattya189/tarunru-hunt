const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM??'/usr/bin/chromium',
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage()
  page.on('pageerror',console.error)
  const origin=process.env.HUNT_URL??'http://127.0.0.1:5173'
  await page.route('**/sniper-qa',route=>route.fulfill({contentType:'text/html',body:'<main id="numbers"></main>'}))
  await page.goto(origin+'/sniper-qa')
  const results=await page.evaluate(async ({driverPath,target,seeds,only,variants})=>{
    const files=['monster-model','hunter','world','fields','effects','config','battle','ganmel/config','ganmel/battle','flare/model','reaper/model','mimic/meganesama','sniper/combat','utsumania/config','utsumania/battle']
    const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword,greatswordCharge,tidebeast},{Battle},{ganmel,attacks:ganmelAttacks,roll:ganmelRoll},{GanmelBattle},{FlareModel},{ReaperModel},{loadMeganesama},{sniper,sniperChargeTime},{utsumania,dollData},{UtsumaniaBattle}]=
      await Promise.all(files.map(name=>import('/src/'+name+'.ts')))
    const {driver}=await import(driverPath)
    const boss=target==='ganmel'?ganmel:target==='utsumania'?utsumania:tidebeast
    const arena=new Arena(fieldFor(boss.fieldId));await arena.prepare()
    const enemy=await MonsterModel.load(boss)
    const fx=new Effects()
    fx.limit=6
    const hunter=new HunterModel()
    const Combat=target==='ganmel'?GanmelBattle:target==='utsumania'?UtsumaniaBattle:Battle
    const b=new Combat(enemy,hunter,arena,fx,greatsword)
    if(target==='utsumania')b.attach(await Promise.all([MonsterModel.load(dollData),MonsterModel.load(dollData)]))
    const [flare,reaper,summons]=await Promise.all([FlareModel.load(),ReaperModel.load(),loadMeganesama()])
    const originals={...sniper}
    const rows=[]
    for(const id of only?['sniper']:['greatsword','flare','reaper','prankster','mimic','sniper']){
      b.selectHunter(id==='flare'?flare:undefined,id==='reaper'?reaper:undefined,id==='prankster',id==='mimic'?summons:undefined,id==='sniper')
      for(const variant of id==='sniper'?variants:[{}]){
        const {policy,...settings}=variant
        Object.assign(sniper,originals,settings)
        for(const seed of seeds){
          let rnd=seed
          Math.random=()=>((rnd=(Math.imul(rnd,1664525)+1013904223)>>>0)/4294967296)
          b.reset();b.selectLockTarget(enemy)
          const bot=driver(b,id,{greatswordCharge,sniper,sniperChargeTime,ganmelAttacks,ganmelRoll},{...policy})
          const damage=[]
          let time=0
          for(let i=0;i<60*160&&!b.outcome;i++){
            const hp=b.bossHp
            if(fx.hitstop>0)fx.hitstop=Math.max(0,fx.hitstop-1/60)
            else b.update(1/60,bot.next(0),0)
            if(hp>b.bossHp) damage.push([+b.elapsed.toFixed(2),hp-b.bossHp,+b.sniperDistance.toFixed(2)])
            fx.update(1/60,p=>p)
            time++
          }
          rows.push({id,seed,variant,outcome:b.outcome,seconds:+b.elapsed.toFixed(2),real:+(time/60).toFixed(2),hp:b.hp,boss:b.bossHp,...bot.telemetry,damage:id==='sniper'?damage:undefined})
        }
      }
    }
    return rows
  },{driverPath:'/tools/sniper-driver.mjs',target:process.env.HUNT_TARGET??'tidebeast',
     seeds:JSON.parse(process.env.HUNT_SEEDS??'[123,456,789]'),only:!!process.env.HUNT_ONLY_SNIPER,
     variants:JSON.parse(process.env.HUNT_VARIANTS??'[{}]')})
  for(const row of results) console.log(JSON.stringify(row))
}finally{await browser.close()}
