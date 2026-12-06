import {Controls} from '/src/input.ts'

export function characterInputChecks(){
  const input=new Controls(document.createElement('canvas'),{reset(){},value:{x:0,y:0}})
  input.enabled=true
  const tap=code=>{
    window.dispatchEvent(new KeyboardEvent('keydown',{code,cancelable:true}))
    window.dispatchEvent(new KeyboardEvent('keyup',{code,cancelable:true}))
  }
  const result={}
  for(const id of ['greatsword','flare','reaper','tachi','sniper','naganotama','mimic','prankster']){
    input.clear()
    input.reaperMode=id==='reaper';input.greatswordMode=id==='greatsword';input.tachiMode=id==='tachi'
    tap('KeyR')
    result[id]=input.take('mark')
    if(result[id]!==['greatsword','reaper'].includes(id))throw Error(id+' received another character’s R action')
    tap('KeyE')
    if(!input.take('skill'))throw Error(id+' dropped E')
  }
  input.enabled=false
  return result
}
