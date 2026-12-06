import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { createServer } from 'vite'


const server=await createServer({server:{middlewareMode:true},optimizeDeps:{noDiscovery:true,include:[]}})
const origin='http://mimic.test'
try {
    // Run the same game code and GLB rigs in Node. Stub only rendering and audio-facing DOM.
    const noop=()=>{}
    const gradient={addColorStop:noop}
    const context=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})}, {get:(o,k)=>o[k]??(String(k).startsWith('create')?()=>gradient:noop)})
    const node=()=>({style:{},classList:{add:noop,remove:noop},append:noop,appendChild:noop,remove:noop,getContext:()=>context,addEventListener:noop,removeEventListener:noop})
    globalThis.document={querySelector:node,createElement:node,createElementNS:node}
    globalThis.self=globalThis
    globalThis.Worker=class {
      postMessage(message) {if(!Array.isArray(message))return;const [data]=message;queueMicrotask(()=>this.onmessage({data:Uint8Array.from(gunzipSync(data))}))}
      terminate() {}
    }
    globalThis.ProgressEvent=class ProgressEvent extends Event { constructor(type,detail){super(type);Object.assign(this,detail)} }
    globalThis.createImageBitmap=async()=>({width:1,height:1,close:noop})
    const fetchNative=globalThis.fetch
    globalThis.Request=class extends Request {constructor(url,...rest){super(typeof url==='string'&&url.startsWith('/')?new URL(url,origin):url,...rest)}}
    globalThis.fetch=async(resource,options)=>{
      const url=new URL(resource.url??resource,origin)
      if(url.origin!==origin) return fetchNative(resource,options)
      try {return new Response(await readFile(resolve('public','.'+url.pathname)))}
      catch {return new Response('',{status:404})}
    }
    const load=name=>server.ssrLoadModule('/src/'+name+'.ts')
const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword,tidebeast},{Battle,battleStep},{loadMeganesama},{spec},{mimicCharge}]=await Promise.all(['monster-model','hunter','world','fields','effects','config','battle','mimic/meganesama','mimic/techniques','mimic/combat'].map(load))
const arena=new Arena(fieldFor('FIELD_002'));await arena.prepare()
const model=await MonsterModel.load(tidebeast),h=new HunterModel(),fx=new Effects(),mobs=await loadMeganesama(),b=new Battle(model,h,arena,fx,greatsword)
b.selectHunter(undefined,undefined,false,mobs)
const m=b.mimic, keys=new Set(),held=new Set(),log=[]
let age=0
const q={movement:o=>{o.x=o.y=0},has:k=>keys.has(k),take:k=>keys.delete(k),held:k=>held.has(k),clearCombatBuffer:()=>keys.clear(),cancelGestures(){},updateGestures(){},chargeAge:()=>age,takeChargeRelease:()=>false,takeChargeCancel:()=>false}
function tick(n=1){for(let i=0;i<n;i++)b.update(battleStep,q,0)}
function press(key){keys.add(key);tick()}
function setup(){
 b.reset();keys.clear();held.clear();age=0
 b.m.set(0,0,0);b.p.set(0,0,1.6);b.selectLockTarget(model)
 b.updateBoss=()=>model.animate('idle',0)
 b.hunter.root.updateMatrixWorld(true);model.root.updateMatrixWorld(true);model.animate('idle',0)
}
function check(ok,message){if(!ok)throw Error(message+' '+JSON.stringify({state:b.playerState,pt:b.pt,time:b.elapsed,opening:m.context(b.elapsed),move:m.move,points:m.points}));console.log('PASS',message)}
function attack(n=1){
 press('attack')
 for(let i=1;i<n;i++){while(b.pt<.56)tick();keys.add('attack');while(b.combo<i)tick()}
 while(b.pt<b.strike.windup+b.strike.active-.015)tick()
}
for(const stage of [1,2,3]){
 setup();attack(stage);keys.add('charge');tick(2)
 check(m.move==='double','normal hit stage '+stage+' -> tap K')
}
setup();b.p.z=15;attack();press('mark');check(m.move!=='sweep','whiff never starts sweep')
setup();attack();held.add('charge');keys.add('charge');age=.07;tick(3);check(!m.move,'K held does not fire a double')
age=.21;tick();check(b.playerState==='charge'&&b.pt>=.21,'K hold retains elapsed press time')
tick(36);held.clear();tick();check(b.charged&&b.power===mimicCharge.fullPower,'full charge multiplier')
while(b.playerState==='swing' && b.pt<.405)tick()
m.points=2;press('skill');check(m.move==='assault' && m.points===1,'heavy hit -> assault')
setup();attack();m.points=2;keys.add('skill');tick(2);check(m.move==='follow','normal hit -> follow')
setup();attack();keys.add('mark');tick(2);check(m.move==='sweep','normal hit -> sweep')
setup();attack();while(b.playerState!=='free')tick()
tick(28);press('mark');check(m.move==='sweep','confirmed bite still branches after .46 s')
setup();attack();while(b.playerState!=='free')tick()
tick(39);press('mark');check(m.move==='leap','expired bite returns to ordinary leap')
setup();press('mark');check(m.move==='leap' && m.leapReadyAt>b.elapsed+6.9,'raw R starts shared seven seconds')
tick(48);press('dodge');tick(35);press('mark');check(m.move!=='low' && b.elapsed<m.leapReadyAt,'roll cannot bypass cooldown')
setup();press('dodge');tick(34);keys.add('mark');tick(3);check(m.move==='low' && !b.dodgeInvulnerable,'roll -> low, no dodge immunity')
setup();press('dodge');while(b.playerState!=='free')tick()
tick(30);press('mark');check(m.move==='low' && !b.dodgeInvulnerable,'roll follow-up still branches after .50 s')
function guard(precise=true,unblockable=false){held.add('guard');press('guard');if(!precise)tick(62);b.resolvePlayerDamage({damage:12,unblockable},b.m,1,1)}
setup();guard();const stock=m.points;press('skill');check(!m.move && m.points===stock,'guard held prevents reply')
held.clear();keys.add('mark');keys.delete('skill');tick();check(m.move==='revenge' && m.points===stock,'JG -> revenge, no bonus points')
setup();guard();held.clear();keys.add('skill');tick();check(m.move==='reply','JG -> reply')
setup();guard(false);held.clear();press('mark');check(m.move==='leap' && m.points===0,'normal guard cannot counter')
setup();guard(true,true);check(m.points===0 && b.playerState==='hit','unblockable interrupts guard')
keys.add('mark');tick(40);check(m.leapReadyAt===0,'no stored attack after hit')
setup();m.points=0;press('skill');check(b.playerState==='free'&&!m.shots.length,'no summon without stock')
setup();m.points=6;const colors=[]
for(const cast of ['cast','follow','assault','reply','cast'])colors.push(m.summon(1,b.p,0,model,cast).color)
check(colors.join()==='green,blue,purple,green,blue'&&m.points===1&&m.cooldown(1)===8&&!m.summon(8.999,b.p,0,model,'reply'),'all casts share color, stock, volley and cooldown')
m.poisonTarget(model,2);m.poisonTarget(model,2.8);check(m.poison.get(model).next===3 && m.poison.get(model).remaining===4,'poison refresh preserves tick')
setup();attack();b.stamina=0;keys.add('mark');tick(3);check(!m.move && m.leapReadyAt===0,'no substitution or cooldown at low stamina')
setup();m.grant('guard',0,.8);tick(50);press('mark');check(m.move==='leap','JG option expires after .8 s')
setup();press('mark');b.reset();check(!m.move&&!m.shots.length&&m.leapReadyAt===0&&!m.context(0)&&m.nextColor==='green','retry clears all')
setup();attack();const hardwareAge=q.chargeAge;delete q.chargeAge
held.add('charge');press('charge');tick(14)
check(b.playerState==='charge' && b.pt>=.18,'held K is timed on adapters without physical timestamps')
q.chargeAge=hardwareAge;held.clear()
setup();press('charge');tick(14);while(b.playerState==='swing' && b.pt<.405)tick()
keys.add('mark');tick()
check(b.playerState==='swing' && !m.move && m.leapReadyAt===0,'ordinary R cannot cancel heavy recovery')
setup();m.points=2;m.grant('heavy',b.elapsed,b.elapsed+.8);keys.add('skill');keys.add('charge');tick()
check(m.move==='assault','confirmed summon branch precedes a simultaneous ordinary K')
setup();m.points=2;m.grant('roll',b.elapsed,b.elapsed+.2);keys.add('skill');keys.add('mark');tick()
check(m.move==='low' && m.points===2,'roll branch precedes simultaneous ordinary summon')
setup();b.p.set(0,0,12);q.legacyMimic=true;m.points=1;press('skill')
check(b.playerState==='skill' && m.duration===.24 && m.shots[0]?.age>=0 && m.shots[0]?.model.scale.x===.60,'archived input replay keeps original launch and recovery')
delete q.legacyMimic
const [{ganmel},{GanmelBattle},{earthGanmelTrio},{MultiBattle}]=await Promise.all(['ganmel/config','ganmel/battle','quests','multi-battle'].map(load))
const hammer=await Promise.all([1,2,3].map(()=>MonsterModel.load(ganmel)))
const opponents=hammer.map(enemy=>new GanmelBattle(enemy,h,arena,fx,greatsword))
const multi=new MultiBattle(opponents,earthGanmelTrio,[[-1.4,-.75],[0,-1.6],[1.4,-.75]],h,arena,fx,greatsword)
multi.selectHunter(undefined,undefined,false,mobs);multi.reset()
multi.p.set(0,0,0);multi.playerYaw=Math.PI
const positions=[[-1.4,-.75],[0,-1.6],[1.4,-.75]]
opponents.forEach((boss,i)=>{boss.m.set(positions[i][0],0,positions[i][1]);boss.monster.animate('idle',0);boss.updateBoss=()=>boss.monster.animate('idle',0)})
multi.mimic.grant('bite',0,1);keys.clear();held.clear();keys.add('mark')
const counts=[0,0,0]
opponents.forEach((boss,i)=>{const orig=boss.applyMonsterHit.bind(boss);boss.applyMonsterHit=(...args)=>{const damage=orig(...args);if(damage>0)counts[i]++;return damage}})
for(let i=0;i<42;i++)multi.update(battleStep,q,0)
check(counts.every(n=>n===1),'220° sweep hits three targets once: '+counts.join(','))
// A complete miss leaves counter feedback and hitstop untouched.
setup();b.p.z=20;fx.hitstop=0;m.grant('guard',b.elapsed,b.elapsed+.8);press('mark');tick(38)
check(fx.hitstop===0 && b.bossHp===model.data.hp,'missed counter has no hitstop or damage')
}finally{await server.close()}
