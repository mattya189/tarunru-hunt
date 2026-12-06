// Test the real keyboard reservation hook and battle dispatch in the balance harness.
export async function checkFlareFollowup(){
  await huntBalance.load('balance-fixed')
  const {battle:b,input}=await huntBalance.equip('flare')
  b.updateBoss=()=>{}
  let ms=0
  Object.defineProperty(performance,'now',{configurable:true,value:()=>ms})
  const step=()=>{
    ms+=1000/60
    b.update(1/60,input,0)
    input.endFrame()
  }
  const wait=n=>{for(let i=0;i<n;i++)step()}
  const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,cancelable:true}))
  const tap=code=>{key(code,true);key(code,false);step()}
  const reset=()=>{input.clear();b.reset();step()}
  const checks=[]
  const check=(ok,name)=>{
    if(!ok)throw Error(name+' '+JSON.stringify({cast:b.flare.cast?.clip,open:b.flareChainOpen,held:input.held('attack'),elapsed:b.elapsed}))
    checks.push(name)
  }
  try{
    reset();key('KeyJ',true);wait(23)
    check(!b.flareChainOpen,'held-fire hides follow-up')
    tap('KeyF');wait(16)
    check(b.flare.cast?.clip==='Focus','held-fire reserves ordinary Focus through bolt recovery')
    key('KeyJ',false)

    reset();tap('KeyJ');wait(61)
    check(b.flareChainOpen,'follow-up still open after roughly .50 s of free movement')
    tap('KeyF')
    check(b.flare.cast?.clip==='Twin','late release-fire input dispatches Twin')

    reset();tap('KeyJ');wait(70)
    check(!b.flareChainOpen,'late follow-up expires')
    tap('KeyF')
    check(b.flare.cast?.clip==='Focus','expired follow-up returns to ordinary Focus')

    reset();tap('KeyJ');wait(24)
    key('KeyF',true);key('KeyF',false)
    key('Space',true);key('Space',false);step()
    check(!b.flare.pending && b.playerState==='dodge','dodge wins over a reserved spell')

    reset();key('KeyJ',true);wait(23);key('KeyJ',false);wait(10)
    check(b.flareChainOpen,'releasing continuous fire offers the latest bolt rather than starting another')
  }finally{b.reset();input.clear();delete performance.now}
  return checks
}
