import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
const {chromium,webkit}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=process.env.HUNT_BROWSER==='webkit'
  ? await webkit.launch({executablePath:process.env.HUNT_WEBKIT})
  : await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const errors=[],rpc=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('https://*.supabase.co/**',async route=>{
    const op=route.request().url().split('/').pop();rpc.push(op)
    await route.fulfill({json:op==='hunt_begin_run'?'dev-ticket':op==='hunt_finish_run'?50000:[]})
  })
  await page.goto((process.env.HUNT_URL??'http://127.0.0.1:5173')+'/?test')
  for(const selector of ['[data-cmd=quest-menu]','[data-cmd=event]','[data-event-quest=utsumania]','[data-cmd=start]','[data-hunter=greatsword]','[data-cmd=deploy]'])await page.locator(selector).click()
  await page.waitForFunction(()=>window.huntTest?.battle?.monster.data.id==='utsumania',{},{timeout:60000})
  await page.locator('#curse-hud').waitFor()
  if(process.env.UTSU_SCREENSHOT){
    await page.evaluate(()=>{const b=window.huntTest.battle;b.reset();b.start('doll')})
    await page.waitForFunction(()=>window.huntTest.battle.reticleTargets.length===2)
    await page.screenshot({path:process.env.UTSU_SCREENSHOT})
  }
  const audit=await page.evaluate(async()=>{
    const T=await import('/node_modules/.vite/deps/three.js')
    const b=window.huntTest.battle
    const check=(ok,msg)=>{if(!ok)throw Error(msg)}
    const step=(sec)=>{for(let i=0;i<Math.ceil(sec*60);i++){b.elapsed+=1/60;b.updateBoss(1/60)}}
    const start=id=>{b.reset();b.p.set(0,0,2);b.m.set(0,0,0);b.start(id)}
    check(b.monster.details.bones.length===89,'skeleton')
    check(b.monster.details.clips.length>=24,'motion clips')
    start('leave');step(4.95);check(b.stacks===1&&b.hp===130,'one mark without damage')
    b.reset();b.next=Infinity;b.infect(100);check(b.illness===8&&b.movementPenalty===.75&&b.staminaRecoveryScale===.5,'status reductions')
    b.elapsed=8;b.infect(60);check(!b.illness&&!b.pollution,'status immunity')
    b.elapsed=11;b.infect(25);check(b.pollution===25,'status rearmed')
    start('leave');b.p.set(0,0,10);step(4.99);check(!b.stacks,'leaving circle avoids mark')
    for(const id of ['sweep','slam','repel','wave']){
      start(id);b.guard=true
      step(.1)
      const marker=id==='slam'?b.visuals.warning.root.children[0]:b.visuals.arcs[id]
      check(marker.visible&&marker.material.color.getHex()===0xff3745,'red attack warning '+id)
      const before=b.hp;step(b.active.wind+.26)
      check(b.hp<before&&b.hp>before-20&&b.stamina<100,'guarded '+id)
    }
    start('leave');b.guard=true;b.playerState='dodge';step(4.99);check(b.stacks===1,'dodge and guard cannot cancel mark')
    start('diary');check(!b.acceptBossDamage(),'diary invulnerability');step(1.45);check(b.hp===130,'diary wind-up');step(.1)
    check(b.hp===20&&b.illness>7.5,'diary fixed damage')
    step(.2);check(b.acceptBossDamage()&&b.openUntil>b.elapsed+3.7,'diary recovery')
    start('doll');step(1.45);const d=b.dolls.find(d=>d.hp)
    check(d?.hp===100&&b.reticleTargets.includes(d.model),'doll placement and reticle')
    const center=d.model.root.position
    b.p.copy(center).add(new T.Vector3(10,0,0));b.elapsed+=3;b.fieldStep(1/60)
    check(b.pollution>0,'expanded doll field')
    const projectile=b.shots.find(s=>s.owner===d)
    check(projectile && Math.abs(projectile.mesh.position.x-center.x-.2)<.001,'fast doll projectile')
    b.strikeSecondary(100,()=>0,true)
    check(!b.shots.some(s=>s.owner===d)&&!d.hp&&b.openUntil>=b.elapsed+2.49&&b.staggerUntil>=b.elapsed+1.49,'doll break cleans source')
    start('doll');step(1.45)
    const source=b.dolls.find(d=>d.hp);b.start('thread')
    b.p.copy(b.m).lerp(source.model.root.position,.5);b.guard=true;step(1.1);check(!b.pull&&b.hp>107,'guard blocks pull')
    b.guard=false;b.immune=0;b.start('thread');step(1.04);check(!!b.pull,'unguarded thread pulls')
    const priorEnd=b.openUntil;b.elapsed=source.end+.01;b.fieldStep(1/60);check(!source.hp&&!b.pull&&b.openUntil===priorEnd,'natural expiry cleans source without stagger')
    for(const x of [-21,0,21])for(const z of [-21,0,21]){
      b.reset();b.p.set(x,0,z);b.m.set(x,0,z+2);b.arena.resolve(b.m,.85)
      b.start('surge')
      check(b.safe.length>=4&&b.safe.length<=6&&b.safe.every(p=>!b.arena.blocksGround(p.x,p.z,2.5)),'safe layout')
      check(b.safe.some(p=>p.distanceTo(b.p)<=8),'reachable refuge')
    }
    b.p.copy(b.safe[0]);step(3.51);check(b.hp===130,'safe refuge')
    start('surge');step(1.9);const unsafe=[[-16,-16],[16,-16],[-16,16],[16,16],[0,0]].find(([x,z])=>b.safe.every(s=>Math.hypot(s.x-x,s.z-z)>2.5))
    b.p.set(unsafe[0],0,unsafe[1]);check(b.hp===130,'surge wind-up');step(.2);check(b.hp===82,'surge hits after two seconds');step(1.42);check(b.hp===82,'single surge hit')
    b.reset();b.stacks=3;b.surgeAt=0;b.bossHp=900;step(1.1);check(b.active.id==='diary','priority')
    b.reset();b.bossHp=b.monster.data.hp*.4;step(1.1);check(b.rage,'enrage threshold')
    b.reset();check(!b.rage&&!b.stacks&&!b.pollution&&b.reticleTargets.length===1,'retry clean')
    const model=b.monster, scene=new T.Scene(),saved=model.root.parent
    scene.background=new T.Color(0x25213c);scene.add(model.root,new T.AmbientLight(0xffffff,2))
    const sun=new T.DirectionalLight(0xffefd9,2.8);sun.position.set(2,6,7);scene.add(sun)
    const camera=new T.PerspectiveCamera(29,1,.1,30),renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(320,320)
    const capture=(model,p,y,z)=>{
      model.root.position.set(0,0,0);model.animate('idle',0)
      camera.position.set(.2,y,z);camera.lookAt(p);renderer.render(scene,camera)
      return renderer.domElement.toDataURL('image/webp',.92).split(',')[1]
    }
    const icon=capture(model,new T.Vector3(-.15,1.73,.1),1.9,4.9)
    scene.remove(model.root);saved.add(model.root)
    const doll=b.dolls[0].model,parent=doll.root.parent;scene.add(doll.root);doll.root.visible=true
    const dollIcon=capture(doll,new T.Vector3(0,.68,0),.8,3)
    parent.add(doll.root);renderer.dispose();renderer.forceContextLoss()
    b.reset();b.hitOpponent(b.monster.parts[0],100000,false)
    return {icon,dollIcon,bones:model.details.bones.length,clips:model.details.clips.length}
  })
  if(process.env.UTSU_ICONS)for(const [key,name] of [['icon','utsumania'],['dollIcon','utsumania-doll']])
    await writeFile('public/icons/'+name+'.webp',Buffer.from(audit[key],'base64'))
  await page.getByText('討伐成功',{exact:true}).waitFor()
  assert.equal(await page.locator('[data-cmd=boss-rankings],#ranking-result').count(),0)
  await page.locator('.result-time').waitFor()
  await page.locator('[data-cmd=retry]').click()
  await page.waitForFunction(()=>window.huntTest.battle.stacks===0&&!window.huntTest.battle.outcome)
  assert(!rpc.some(op=>['hunt_begin_run','hunt_finish_run','hunt_save_score','hunt_list_scores'].includes(op)))
  assert.deepEqual(errors,[])
  console.log('Quest entry, GLB ('+audit.bones+' bones, '+audit.clips+' clips), mechanics, mobile HUD, result, retry, local clear time and event ranking exclusion passed')
} finally {await browser.close()}
