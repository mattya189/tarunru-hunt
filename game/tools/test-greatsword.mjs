import {loadEncounter} from './sword-lab.mjs'

// Browser fixture uses real controls, a fixed clock, an out-of-range target and the normal battle update.
export async function verify(fps=60) {
  const {Controls}=await import('/src/input.ts')
  const b=await loadEncounter('tarunru'),canvas=document.createElement('canvas')
  document.body.append(canvas)
  const stick={value:{x:0,y:0},reset(){this.value.x=this.value.y=0}}
  const input=new Controls(canvas,stick)
  input.greatswordMode=input.enabled=true
  b.updateBoss=()=>{}
  let ms=0,checks=[]
  Object.defineProperty(performance,'now',{configurable:true,value:()=>ms})
  function check(name,ok) {if(!ok)throw Error(name+' '+JSON.stringify([b.playerState,b.pt,b.sword,b.stamina]));checks.push(name)}
  const tick=(frames=1)=>{for(let i=0;i<frames;i++){ms+=1000/fps;for(let j=0;j<60/fps;j++){
    input.atStep(ms-(60/fps-1-j)*1000/60);b.update(1/60,input,0);input.endFrame();input.atStep()
  }}}
  const until=(cond,limit=180)=>{for(let i=0;i<limit && !cond();i++)tick();if(!cond())throw Error('timeout '+String(cond)+' '+b.playerState)}
  function reset(){input.clear();b.reset();b.p.set(12,0,10);tick()}
  const codes={attack:'KeyJ',charge:'KeyK',skill:'KeyE',mark:'KeyR',guard:'KeyL',dodge:'Space',potion:'KeyH'}
  const key=(id,on)=>window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code:codes[id],cancelable:true}))
  const tap=id=>{key(id,true);key(id,false)}
  const hit=(props={})=>b.resolvePlayerDamage({damage:20,knockdown:false,...props},b.m,1)
  const at=t=>until(()=>b.pt+1e-9>=t)
  function start(k){tap(k);tick()}
  const normal=()=>{reset();start('attack')}
  try {
    normal();check('normal I',b.strike.damage===46)
    at(.54);tap('attack');until(()=>b.combo===1);check('normal II',b.strike.damage===55)
    at(.56);tap('attack');until(()=>b.combo===2);check('normal III',b.strike.damage===77)
    for(const [hold,power] of [[.05,1],[.55,1.6],[1.15,4.5]]) {
      reset();key('charge',true);tick();at(hold);key('charge',false);tick()
      check('standalone charge '+power,b.strike.damage*b.power===63*power)
    }
    reset();key('charge',true);tick();at(1.82);until(()=>b.playerState==='swing')
    check('automatic full charge',b.power===4.5);key('charge',false)
    normal();at(.22);tap('skill');at(.61);check('expired 200ms buffer',b.playerState==='swing')
    normal();at(.39);tap('skill');at(.50);check('active hit cannot be cancelled',b.playerState==='swing')
    until(()=>b.sword.pose==='wheel');check('buffered wheel on whiff',b.skillCooldown>4.9)
    at(.32);tap('attack');until(()=>b.sword.pose==='pursuit');check('pursuit after wheel',b.strike.damage===58)
    at(.29);key('charge',true);until(()=>b.sword.pose==='linked');at(.95);key('charge',false);tick()
    check('pursuit into linked charge',b.power===4.5);at(.74);tap('attack');until(()=>b.sword.pose==='lift')
    check('full into lift',b.strike.damage===65)
    normal();at(.42);tap('charge');until(()=>b.charged&&b.playerState==='swing')
    check('release while queued',b.power===1)
    normal();at(.41);key('charge',true);until(()=>b.sword.pose==='linked');at(.46);key('charge',false);tick()
    check('linked partial tier',b.power===1.6)
    reset();start('skill');check('standalone advancing slash',b.sword.pose===undefined && b.skillCooldown>4.9)
    at(.28);key('charge',true);until(()=>b.sword.pose==='rushCharge');check('rush charge',b.playerState==='charge')
    key('charge',false)
    for(const side of [-1,1]) {
      normal();stick.value.x=side;at(.40);tap('skill');until(()=>b.sword.pose==='wheel')
      check('wheel direction '+side,Math.sign(b.skillDirection.x)===-side);at(.32);tap('skill')
      until(()=>b.playerState==='free');check('shared step cooldown '+side,b.skillCooldown>4)
    }
    reset();start('mark');at(.10);hit();check('startup is vulnerable',b.playerState==='hit')
    reset();b.stamina=20;b.staminaDelay=1;start('mark');at(.21);const hp=b.hp;hit()
    check('single payment & normal guard chip',b.sword.pose==='counterHit' && b.hp===hp-5 && b.stamina===0)
    hit();check('second hit interrupts riposte',b.playerState==='hit')
    reset();start('mark');at(.21);hit({unblockable:true});check('unblockable',b.playerState==='hit')
    reset();start('mark');at(.66);check('miss recovery',b.playerState==='brace');until(()=>b.playerState==='free')
    check('miss cooldown',b.counterCooldown>6.9)
    normal();at(.4);tap('mark');until(()=>b.sword.pose==='parry');at(.09);hit()
    check('fast parry',b.sword.pose==='parryHit'&&b.strike.damage===120)
    reset();key('guard',true);tick();hit();tap('mark');tick();key('guard',false)
    check('just guard into direct retort',b.sword.pose==='retort'&&b.strike.damage===95&&b.stamina===80)
    until(()=>b.playerState==='free');start('mark');check('no repeated retort',b.playerState==='free')
    reset();start('dodge');at(.44);tap('attack');at(.54);check('roll lasts full duration',b.playerState==='dodge')
    until(()=>b.sword.pose==='rollSlash');check('roll slash',b.strike.damage===45)
    normal();at(.40);tap('skill');hit();until(()=>b.playerState==='free');check('hit clears queued input',!b.sword.origin && !input.has('skill'))
    normal();at(.53);tap('skill');tap('dodge');tick();check('dodge priority',b.playerState==='dodge' && !input.has('skill'))
    reset();tap('mark');key('guard',true);tick();check('guard priority',b.guard && b.counterCooldown===0);key('guard',false)
    reset();b.stamina=10;start('mark');check('low stamina rejected',b.playerState==='free'&&!b.counterCooldown)
    normal();until(()=>b.playerState==='free');b.hp=70;tap('skill');start('potion')
    check('potion clears route',b.drinking && !b.sword.origin && !input.has('skill'))
    reset();b.stamina=4;key('guard',true);tick();hit();key('guard',false)
    check('guard break clears route',b.guardBroken&&!b.sword.origin)
    normal();until(()=>b.playerState==='free');tick(Math.ceil(fps*.34));start('skill');check('route expires',b.playerState==='skill'&&!b.sword.pose)
    return {fps,checks}
  } finally {delete performance.now}
}
