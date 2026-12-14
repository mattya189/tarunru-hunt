// Anonymous room capabilities are checked before contacting the relay provider.
// Only return short-lived WebRTC credentials. Never log keys, provider URLs or raw errors.
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type,apikey','Cache-Control':'no-store'}
const reply=(status:number,value:unknown={})=>Response.json(value,{headers,status})
function clean(name:string) {
  const text=(Deno.env.get(name)??'').trim()
  const value=text.replace(new RegExp('^'+name+'\\s*=\\s*','i'),'').replace(/^["'](.*)["']$/,'$1').trim()
  return name==='TURN_KEY_API_TOKEN'?value.replace(/^Bearer\s+/i,''):value
}
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return reply(200)
  if(req.method!=='POST')return reply(405)
  let token
  try{token=(await req.json()).token}catch{return reply(400)}
  if(typeof token!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(token))return reply(400)
  try{
    const anon=Deno.env.get('SUPABASE_ANON_KEY')!
    const auth=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/hunt_coop_v1',{
      method:'POST',headers:{'Content-Type':'application/json',apikey:anon,Authorization:'Bearer '+anon},
      body:JSON.stringify({p_token:token,p_action:'turn',p_data:{}}),signal:AbortSignal.timeout(3500)
    })
    if(!auth.ok||!(await auth.json()).id)return reply(403)
    const key=clean('TURN_KEY_ID'),secret=clean('TURN_KEY_API_TOKEN')
    if(!key||!secret)return reply(503,{error:'relay not configured'})
    if(!/^[a-f0-9]{32}$/i.test(key))return reply(503,{error:'invalid key ID format'})
    if(key===secret||/\s/.test(secret)||secret.length<32)return reply(503,{error:'invalid TURN secret format'})
    const res=await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(key)+'/credentials/generate-ice-servers',{
      method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({ttl:1800}),
      signal:AbortSignal.timeout(5500),redirect:'error'
    })
    if(!res.ok){
      const error=await res.json().catch(()=>null)
      const code=error?.errors?.[0]?.code??error?.code
      return reply(502,{error:'provider rejected',upstream:res.status,code:Number.isSafeInteger(code)&&code>=0&&code<1000000?code:undefined})
    }
    const data=await res.json()
    const servers=Array.isArray(data.iceServers)?data.iceServers:[data.iceServers]
    const iceServers=servers.filter(s=>s?.username&&s?.credential&&s?.urls)
    if(!iceServers.length)return reply(502,{error:'no relay endpoints'})
    return reply(200,{iceServers})
  }catch{return reply(502,{error:'relay unavailable'})}
})
