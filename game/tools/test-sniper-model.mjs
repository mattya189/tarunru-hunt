import assert from 'node:assert/strict'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM??'/usr/bin/chromium',
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const base=process.env.HUNT_URL??'http://127.0.0.1:5173'
try{
  const page=await browser.newPage({viewport:{width:1024,height:640},deviceScaleFactor:1,hasTouch:true,isMobile:true})
  const errors=[]
  page.on('pageerror',error=>errors.push(String(error)))
  await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort())
  await page.addInitScript(()=>localStorage.setItem('shiosai-quality','low'))
  await page.goto(base+'/?test')
  const click=selector=>page.locator(selector).click({timeout:25000})
  await click('[data-cmd=quest-menu]')
  await click('[data-cmd=normal-entry]')
  await click('[data-story=emperor-rule]')
  await click('[data-guild-rank="1"]')
  await click('[data-boss=ganmel]')
  await click('[data-cmd=start]')
  await click('[data-hunter=sniper]')
  await click('[data-cmd=deploy]')
  await click('#monster-intro-skip')
  await page.waitForFunction(()=>document.body.dataset.screen==='battle'&&window.huntTest?.battle.sniper,{},{timeout:30000})
  const observed=await page.evaluate(async()=>{
    const [{sniper},{Vector3}]=await Promise.all([import('/src/sniper/combat.ts'),import('/node_modules/.vite/deps/three.js')])
    const {battle:b}=window.huntTest
    const h=b.hunter
    const names=['Body','Head','Cape','Weapon','Upper0','Upper1','Lower0','Lower1','Thigh0','Thigh1','Shin0','Shin1']
    const asset=names.every(name=>h.root.getObjectByName(name))
    const realMaterials=h.root.getObjectByName('Head').geometry.hasAttribute('color')
    const oldBodyHidden=h.standardMeshes.every(mesh=>!mesh.visible)
    const p=h.root.getObjectByName('Lower1')
    h.pose('idle',0,0,0,0)
    const before=p.getWorldPosition(new Vector3())
    h.pose('swing',1.35,1/60,0,0)
    const handsFollow=before.distanceTo(p.getWorldPosition(new Vector3()))>.08
    h.pose('idle',.5,1/60,0,0,false,false,true)
    const reloadMoves=before.distanceTo(p.getWorldPosition(new Vector3()))>.08
    const muzzle=h.sniperMuzzle(new Vector3()).distanceTo(h.weapon.getWorldPosition(new Vector3()))
    const oldUpdate=b.updateBoss
    b.updateBoss=()=>{}
    b.reset();b.selectLockTarget(b.monster);b.m.set(0,0,0);b.p.set(0,0,7);b.monster.animate('idle',0)
    const keys=new Set();let held=false, move=0
    const input={movement:v=>{v.x=move;v.y=0},has:key=>keys.has(key),take:key=>keys.delete(key),
      held:key=>key==='charge'&&held,clearCombatBuffer:()=>keys.clear(),takeChargeCancel:()=>false,takeChargeRelease:()=>false}
    const tick=(n=1)=>{for(let i=0;i<n;i++) b.update(1/60,input,0)}
    const attack=()=>{held=true;keys.add('charge');tick()}
    attack();tick(Math.ceil(sniper.fullTime*60));held=false;tick()
    const damage=b.monster.data.hp-b.bossHp
    const empty=b.sniperNeedsReload
    tick(44);keys.add('charge');tick()
    const reloading=b.sniperReloading
    const lockedPosition=b.p.clone()
    move=.7;keys.add('dodge');tick(12)
    const grounded=b.p.equals(lockedPosition)&&b.sniperReloading
    move=0;tick(31)
    const chambered=!b.sniperNeedsReload&&b.sniperReload>0
    b.selectHunter()
    const stockRestored=h.standardMeshes.every(mesh=>mesh.visible)&&!h.root.getObjectByName('Head')
    b.selectHunter(undefined,undefined,false,undefined,true)
    const reequipped=names.every(name=>h.root.getObjectByName(name))
    b.updateBoss=oldUpdate
    return {asset,realMaterials,oldBodyHidden,handsFollow,reloadMoves,muzzle,damage,empty,reloading,grounded,chambered,stockRestored,reequipped}
  })
  console.log(observed)
  const {muzzle,damage,...flags}=observed
  assert.ok(muzzle>1&&muzzle<1.1)
  assert.equal(damage,1000)
  for(const [label,value] of Object.entries(flags)) assert.equal(value,true,label)
  assert.deepEqual(errors,[],'browser errors')
  if(process.env.HUNT_MODEL_PREVIEW){
    await page.evaluate(async()=>{
      const THREE=await import('/node_modules/.vite/deps/three.js')
      const {HunterModel}=await import('/src/hunter.ts')
      const renderer=new THREE.WebGLRenderer({antialias:true})
      renderer.setSize(960,620);renderer.setPixelRatio(1)
      renderer.setClearColor('#293540')
      renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping
      document.body.replaceChildren(renderer.domElement)
      const scene=new THREE.Scene()
      const camera=new THREE.OrthographicCamera(-2.2,2.2,1.42,-1.42,.1,20)
      camera.position.set(0,1.56,6.5);camera.lookAt(0,1,0)
      scene.add(new THREE.HemisphereLight(0xddeaff,0x8e746d,2.1))
      const light=new THREE.DirectionalLight(0xffe5d2,3.0);light.position.set(-3,4,4);scene.add(light)
      const rim=new THREE.DirectionalLight(0x89c9ee,2);rim.position.set(4,2,-3);scene.add(rim)
      const floor=new THREE.Mesh(new THREE.PlaneGeometry(12,11),new THREE.MeshStandardMaterial({color:0x313e48,roughness:.94}))
      floor.rotation.x=-Math.PI/2;floor.position.y=-.056;scene.add(floor)
      const hunters=Array.from({length:3},()=>new HunterModel())
      await Promise.all(hunters.map(h=>h.prepareSniper()))
      hunters.forEach((h,i)=>{
        h.equipSniper(true);h.root.position.x=(i-1)*1.41
        h.root.rotation.y=[-.13,.93,2.68][i]
        h.pose(i===1?'charge':'idle',.61,0,0,0)
        scene.add(h.root)
      })
      renderer.render(scene,camera)
      requestAnimationFrame(()=>renderer.render(scene,camera))
    })
    await page.locator('canvas').last().screenshot({path:process.env.HUNT_MODEL_PREVIEW})
  }
}finally{await browser.close()}
