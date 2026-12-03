const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM??'/usr/bin/chromium',
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage()
  page.on('pageerror',console.error)
  const origin=process.env.HUNT_URL??'http://127.0.0.1:5173'
  await page.route('**/naganotama-qa',route=>route.fulfill({contentType:'text/html',body:'<main id="numbers"></main>'}))
  await page.goto(origin+'/naganotama-qa')
  await page.exposeFunction('printHuntRow',row=>console.log(JSON.stringify(row)))
  await page.evaluate(async ({driverPath,target,seeds,only,variants})=>{
    const files=['monster-model','hunter','world','fields','effects','config','ganmel/config','ganmel/battle','flare/model','reaper/model','mimic/meganesama','sniper/combat','raven/config','raven/battle','naganotama/combat']
    const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword,greatswordCharge},{ganmel,attacks:ganmelAttacks,roll:ganmelRoll},{GanmelBattle},{FlareModel},{ReaperModel},{loadMeganesama},{sniper,sniperChargeTime},{raven,attacks:ravenAttacks,circle},{RavenBattle},{naganotama}]=
      await Promise.all(files.map(name=>import('/src/'+name+'.ts')))
    const {driver}=await import(driverPath)
    const boss=target==='ganmel'?ganmel:raven
    const arena=new Arena(fieldFor(boss.fieldId));await arena.prepare()
    const enemy=await MonsterModel.load(boss)
    const fx=new Effects()
    fx.limit=6
    const hunter=new HunterModel()
    const Combat=target==='ganmel'?GanmelBattle:RavenBattle
    const b=new Combat(enemy,hunter,arena,fx,greatsword)
    const [flare,reaper,summons]=await Promise.all([FlareModel.load(),ReaperModel.load(),loadMeganesama()])
    const originals={...naganotama}
    for(const id of only?['naganotama']:['greatsword','flare','reaper','prankster','mimic','sniper','naganotama']){
      b.selectHunter(id==='flare'?flare:undefined,id==='reaper'?reaper:undefined,id==='prankster',id==='mimic'?summons:undefined,id==='sniper',id==='naganotama')
      for(const variant of id==='naganotama'?variants:[{}]){
        const {policy,...settings}=variant
        Object.assign(naganotama,originals,settings)
        for(const seed of seeds){
          let rnd=seed
          Math.random=()=>((rnd=(Math.imul(rnd,1664525)+1013904223)>>>0)/4294967296)
          b.reset();b.selectLockTarget(enemy)
          const bot=driver(b,id,{greatswordCharge,sniper,sniperChargeTime,ganmelAttacks,ganmelRoll,ravenAttacks,circle,naganotama},{...policy})
          let time=0
          for(let i=0;i<60*160&&!b.outcome;i++){
            if(fx.hitstop>0)fx.hitstop=Math.max(0,fx.hitstop-1/60)
            else b.update(1/60,bot.next(0),0)
            fx.update(1/60,p=>p)
            time++
          }
          await window.printHuntRow({id,seed,variant,outcome:b.outcome,seconds:+b.elapsed.toFixed(2),real:+(time/60).toFixed(2),hp:b.hp,boss:b.bossHp,...bot.telemetry})
        }
      }
    }
  },{driverPath:'/tools/naganotama-driver.mjs',target:process.env.HUNT_TARGET??'ganmel',
     seeds:JSON.parse(process.env.HUNT_SEEDS??'[123,456,789]'),only:!!process.env.HUNT_ONLY_TAMA,
     variants:JSON.parse(process.env.HUNT_VARIANTS??'[{}]')})
}finally{await browser.close()}
