// No user account required. The room capability is the bearer credential.
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type,apikey','Cache-Control':'no-store'}
const reply=(status:number,value:unknown={})=>Response.json(value,{headers,status})
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return reply(200)
  if(req.method!=='POST')return reply(405)
  const key=Deno.env.get('TURN_KEY_ID'),secret=Deno.env.get('TURN_KEY_API_TOKEN')
  if(!key||!secret)return reply(503,{error:'relay not configured'})
  try{
    const {token}=await req.json()
    if(typeof token!=='string'||!/^[-0-9a-f]{36}$/.test(token))return reply(400)
    const anon=Deno.env.get('SUPABASE_ANON_KEY')!
    const auth=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/hunt_coop_v1',{
      method:'POST',headers:{'Content-Type':'application/json',apikey:anon,Authorization:'Bearer '+anon},
      body:JSON.stringify({p_token:token,p_action:'turn',p_data:{}})
    })
    if(!auth.ok||!(await auth.json()).id)return reply(403)
    const res=await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(key)+'/credentials/generate-ice-servers',{
      method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({ttl:1800})
    })
    if(!res.ok)return reply(502)
    const {iceServers}=await res.json()
    return reply(200,{iceServers:iceServers.filter((s:{credential?:string})=>s.credential)})
  }catch{return reply(400)}
})
