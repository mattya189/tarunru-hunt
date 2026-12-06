import {equip,loadEncounter} from './sword-lab.mjs'
import {Controls} from '/src/input.ts'

export async function verifyComboGrace(fps=60){
  const b=await loadEncounter('tarunru'),canvas=document.createElement('canvas')
  const stick={value:{x:0,y:0},reset(){this.value.x=this.value.y=0}}
  const input=new Controls(canvas,stick)
  b.updateBoss=()=>{}
  const frames=60/fps
  let ms=0
  const checks=[]
  Object.defineProperty(performance,'now',{configurable:true,value:()=>ms})
  const tick=()=>{
    ms+=1000/fps
    for(let j=0;j<frames;j++){
      input.atStep(ms-(frames-1-j)*1000/60)
      b.update(1/60,input,0);input.endFrame();input.atStep()
    }
  }
  const until=(predicate)=>{
    for(let i=0;i<150&&!predicate();i++)tick()
    if(!predicate())throw Error('timed out')
  }
  const wait=seconds=>{const end=b.elapsed+seconds;until(()=>b.elapsed+1e-9>=end)}
  const check=(label,result)=>{
    if(!result)throw Error(label+' '+JSON.stringify({state:b.playerState,pt:b.pt,tachi:b.tachi?.action,sword:b.sword.pose}))
    checks.push(label)
  }
  const keys={attack:'KeyJ',charge:'KeyK',skill:'KeyE',mark:'KeyR',dodge:'Space',guard:'KeyL'}
  const key=(action,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:keys[action],cancelable:true}))
  const tap=action=>{key(action,true);key(action,false)}
  const press=action=>{tap(action);tick()}
  function reset(){input.clear();input.enabled=true;b.reset();b.p.set(12,0,10);tick()}
  const free=()=>b.playerState==='free'
  const walk=(seconds)=>{
    const start=b.p.clone()
    stick.value.x=1;wait(seconds);stick.value.x=0
    return b.p.distanceTo(start)>.2
  }
  try{
    input.greatswordMode=true
    const swordNormal=()=>{reset();press('attack');until(free)}
    swordNormal();check('greatsword walked',walk(.46));press('skill');check('late wheel',b.sword.pose==='wheel')
    swordNormal();wait(.69);press('skill');check('expired wheel falls back to advancing slash',b.playerState==='skill'&&!b.sword.pose)
    swordNormal();wait(.46);tap('skill');tap('dodge');tick();check('greatsword dodge priority',b.playerState==='dodge'&&!input.has('skill'))
    until(free);check('greatsword can walk after dodge',walk(.52));press('attack');check('late roll slash',b.sword.pose==='rollSlash')
    swordNormal();wait(.45);tap('skill');key('guard',true);tick();check('greatsword guard clears old route',b.guard&&!input.has('skill')&&!b.sword.origin);key('guard',false)
    reset();key('guard',true);tick();b.resolvePlayerDamage({damage:20,knockdown:false},b.m,1);key('guard',false)
    wait(.64);press('mark');check('late just guard retort',b.sword.pose==='retort')
    reset();press('attack');until(()=>b.pt>=.39);press('skill');check('active attack not cut short',b.playerState==='swing')
    until(()=>b.sword.pose==='wheel');check('greatsword existing early input still works',b.playerState==='skill')

    await equip(b,'tachi')
    input.greatswordMode=false;input.tachiMode=true
    const tachiNormal=()=>{reset();press('attack');until(free)}
    tachiNormal();check('tachi walked',walk(.46));press('mark');check('late whirl',b.tachi.action==='Whirl')
    tachiNormal();wait(.69);press('mark');check('expired whirl falls back to leap',b.tachi.action==='Leap')
    tachiNormal();wait(.45);tap('mark');key('guard',true);tick();check('tachi guard discards queued attacks',b.guard&&!input.has('mark')&&!b.tachiSource)
    key('guard',false);tick();check('tachi no delayed attack after guard',free())
    tachiNormal();wait(.46);tap('mark');press('dodge');check('tachi dodge clears attack reservation',b.playerState==='dodge'&&!input.has('mark'))
    until(free);check('tachi walked after dodge',walk(.52));press('attack');check('late draw cut',b.tachi.action==='DrawCut')
    reset();press('dodge');until(free);wait(.70);press('attack');check('expired draw cut returns to normal slash',b.tachi.action==='Slash1')
    tachiNormal();wait(.45);tap('mark');b.resolvePlayerDamage({damage:20,knockdown:false},b.m,1)
    until(free);check('tachi hit discards queued attack',!b.tachiSource&&!input.has('mark')&&!b.tachi.action)
    reset();press('attack');until(()=>b.pt>=.14);press('mark');check('tachi active slash not cut short',b.tachi.action==='Slash1')
    until(()=>b.tachi.action==='Whirl');check('tachi existing early input still works',b.playerState==='tachi')
  }finally{
    input.enabled=false
    delete performance.now
  }
  return checks
}
