import { apiKey, backendURL } from '../rankings'
import { isHunterId } from '../hunter-selection'
import type {Mode,Profile} from './catalog'

type Signal={description:RTCSessionDescriptionInit,candidates:RTCIceCandidateInit[]}
export type Member={id:string,profile:Profile,ready:boolean,generation?:string,signal?:Signal}
export type Room={self:string,host:string,room:string,pool:string[]|null,members:Member[],started:boolean}
export type Join={mode:Mode,grade:string,listed:boolean,room?:string,ids:string[],profile:Profile}
export type Packet={type:string,[key:string]:unknown}
const dev=import.meta.env.DEV
const rpc=dev&&import.meta.env.VITE_TEST_RPC||backendURL+'/rest/v1/rpc/hunt_coop_v1'
const now=()=>performance.now()
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
export class Link {
  readonly pc:RTCPeerConnection
  reliable?:RTCDataChannel
  fast?:RTCDataChannel
  rtt=0
  offset=0
  loss=0
  private last=0
  private seq=0
  private candidates:RTCIceCandidateInit[]=[]
  lastHeard=now()
  answered=false
  get ready(){return this.reliable?.readyState==='open'&&this.fast?.readyState==='open'&&now()-this.lastHeard<5500}
  constructor(readonly id:string,readonly generation:string,config:RTCConfiguration,readonly host:boolean,
      receive:(packet:Packet)=>void,onOpen:()=>void){
    const pc=this.pc=new RTCPeerConnection(config)
    pc.onicecandidate=e=>{if(e.candidate)this.candidates.push(e.candidate.toJSON())}
    let notified=false
    const attach=(ch:RTCDataChannel)=>{
      if(ch.label==='state')this.fast=ch
      else if(ch.label==='events')this.reliable=ch
      else {ch.close();return}
      ch.onopen=()=>{this.lastHeard=now();if(this.ready&&!notified){notified=true;this.ping();onOpen()}}
      ch.onmessage=e=>{
        if(typeof e.data!=='string'||e.data.length>(host?3000:64000))return
        let p:Packet
        try{p=JSON.parse(e.data)}catch{return}
        if(!p||typeof p.type!=='string')return
        const time=now()
        this.lastHeard=time
        if(p.type==='ping'){this.send({type:'pong',t:p.t,remote:time});return}
        if(p.type==='pong'){
          const r=time-Number(p.t),offset=Number(p.remote)+r/2-time
          if(r>=0&&r<5000&&Number.isFinite(offset)){
            this.offset=this.rtt?this.offset*.8+offset*.2:offset
            this.rtt=this.rtt?this.rtt*.75+r*.25:r
          }
          return
        }
        if(ch===this.fast){
          const n=Number(p.n)
          if(!Number.isSafeInteger(n)||n<=this.last)return
          this.loss=this.loss*.93+.07*(1-1/(n-this.last))
          this.last=n
        }
        receive(p)
      }
    }
    if(host){
      attach(pc.createDataChannel('events',{ordered:true}))
      attach(pc.createDataChannel('state',{ordered:false,maxRetransmits:0}))
    }else pc.ondatachannel=e=>attach(e.channel)
  }
  send(packet:Packet,fast=false){
    const ch=fast?this.fast:this.reliable
    if(!ch||ch.readyState!=='open'||ch.bufferedAmount>(fast?32768:packet.type==='event'&&(packet.data as Packet)?.type==='end'?1048576:262144))return false
    try{ch.send(JSON.stringify(fast?{...packet,n:++this.seq}:packet));return true}catch{return false}
  }
  ping(){this.send({type:'ping',t:now()})}
  async local():Promise<Signal>{
    const pc=this.pc
    await pc.setLocalDescription(this.host?await pc.createOffer():await pc.createAnswer())
    // Batch candidates with the corresponding SDP generation, including late TURN candidates.
    if(pc.iceGatheringState!=='complete')await Promise.race([delay(5500),new Promise<void>(resolve=>{
      pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')resolve()}
    })])
    const description=pc.localDescription!.toJSON()
    description.sdp=description.sdp?.replace(/^a=(?:candidate:.*|end-of-candidates)\r?\n/gm,'')
    return {description,candidates:this.candidates}
  }
  async remote(signal:Signal){
    if(!signal||!Array.isArray(signal.candidates)||signal.candidates.length>64||
      signal.description?.type!==(this.host?'answer':'offer'))throw Error('接続形式が一致しない')
    await this.pc.setRemoteDescription(signal.description)
    for(const c of signal.candidates)await this.pc.addIceCandidate(c)
    this.lastHeard=now()
    this.answered=true
  }
  close(){this.pc.ondatachannel=null;this.reliable?.close();this.fast?.close();this.pc.close()}
}
export class Network{
  readonly token=crypto.randomUUID()
  room?:Room
  peers=new Map<string,Link>()
  private config?:Promise<RTCConfiguration>
  private iceUntil=0
  private waiting=new Set<string>()
  private timer=0
  private pulse=0
  private stopped=false
  private lastOK=now()
  private change=0
  private serial=0
  private incoming=0
  private tries=new Map<string,number>()
  private relay=false
  private ended=false
  warning=''
  get host(){return !!this.room&&this.room.self===this.room.host}
  get upstream(){return this.peers.get(this.room?.host??'')}
  get connected(){return this.room?.members.every(m=>m.id===this.room!.self||!this.host&&m.id!==this.room!.host||this.peers.get(m.id)?.ready)??false}
  get turn(){return this.relay}
  constructor(readonly changed:()=>void,readonly receive:(id:string,p:Packet)=>void,
    readonly opened:(id:string)=>void,readonly fail:(message:string)=>void){}
  private async request(action:string,data:unknown={}):Promise<Room>{
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),12500)
    try{
      const res=await fetch(rpc,{method:'POST',headers:{apikey:apiKey,'content-type':'application/json'},
        body:JSON.stringify({p_token:this.token,p_action:action,p_data:data}),signal:controller.signal,keepalive:action==='leave'})
      if(!res.ok)throw Error((await res.json()).message||'接続失敗')
      return await res.json()
    }finally{clearTimeout(timer)}
  }
  private async ice():Promise<RTCConfiguration>{
    if(dev&&import.meta.env.VITE_TEST_ICE)return JSON.parse(import.meta.env.VITE_TEST_ICE)
    const iceServers:RTCIceServer[]=[{urls:'stun:stun.cloudflare.com:3478'}]
    this.relay=false
    try{
      const res=await fetch(backendURL+'/functions/v1/hunt-turn',{method:'POST',headers:{apikey:apiKey,'content-type':'application/json'},
        body:JSON.stringify({token:this.token}),signal:AbortSignal.timeout(10500)})
      if(res.ok){
        const data=await res.json()
        if(Array.isArray(data.iceServers)&&data.iceServers.length){
          iceServers.push(...data.iceServers)
          this.relay=true
        }
      }
    }catch{/* Direct ICE remains usable while relay issuance is unavailable. */}
    if(!this.relay)this.iceUntil=now()+125000
    return {iceServers}
  }
  async join(options:Join){
    const version='coop-2-'+(document.querySelector<HTMLMetaElement>('meta[name=game-build]')?.content??'dev')
    const room=await this.request('join',{...options,version})
    if(this.stopped){void this.request('leave').catch(()=>{});return}
    this.accept(room)
    this.pulse=window.setInterval(()=>{
      for(const link of this.peers.values())link.ping()
      this.changed()
    },1500)
    void this.poll()
  }
  async update(action:'ready'|'start',data:unknown){
    this.change++
    const room=await this.request(action,data)
    this.change++
    if(!this.stopped)this.accept(room)
    return room
  }
  private async poll(){
    if(this.stopped||this.ended)return
    const change=this.change
    try{
      const next=await this.request('poll')
      if(this.stopped||this.ended)return
      if(this.change===change)this.accept(next)
      this.warning=''
    }catch(error){
      if(this.stopped||this.ended)return
      this.warning='接続を確認中…'
      if(/expired|closed/.test(String(error))||now()-this.lastOK>34000){
        this.fail('部屋との通信が終了した');return
      }
    }
    if(!this.stopped&&!this.ended)this.timer=window.setTimeout(()=>void this.poll(),this.room?.started&&this.connected?3800:1200)
  }
  private accept(room:Room){
    for(const m of room.members){
      if(!isHunterId(m.profile?.hunter)||typeof m.profile.name!=='string')throw Error('参加情報が不正')
      m.profile.name=m.profile.name.slice(0,12)
    }
    this.lastOK=now()
    this.room=room
    for(const [id,link] of this.peers)if(!room.members.some(m=>m.id===id)){
      link.close();this.peers.delete(id)
    }
    if(!this.host&&!room.members.some(m=>m.id===room.host)){this.fail('ホストが退出した');return}
    for(const m of room.members){
      if(m.id===room.self||!this.host&&m.id!==room.host||this.waiting.has(m.id))continue
      const info=this.host?m:room.members.find(x=>x.id===room.self)!
      const link=this.peers.get(m.id)
      if(this.host&&link&&info.generation===link.generation&&info.signal&&!link.answered){
        link.answered=true
        void link.remote(info.signal).catch(()=>link.close())
      }else if(this.host?(!link||!link.ready&&(link.pc.connectionState==='closed'||link.pc.connectionState==='failed'||now()-link.lastHeard>(link.answered?9000:29000))):
        !!info.signal&&info.generation!==link?.generation){
        if((this.tries.get(m.id)??0)>=4){
          if(room.started&&this.host){link?.close();continue}
          this.fail(this.relay?'接続できなかった。回線を確認して再試行してね':'中継を利用できず、直接接続もできなかった。再試行してね');return
        }
        void this.connect(m.id,info)
      }
    }
    this.changed()
  }
  private async connect(id:string,info:Member){
    this.waiting.add(id)
    this.tries.set(id,(this.tries.get(id)??0)+1)
    try{
      if(now()>=this.iceUntil){this.iceUntil=now()+25*60000;this.config=undefined}
      const config=await (this.config??=this.ice())
      if(this.stopped||!this.room?.members.some(m=>m.id===id))return
      this.peers.get(id)?.close()
      const generation=this.host?crypto.randomUUID():info.generation!
      const link=new Link(id,generation,config,this.host,p=>{
        if(this.stopped||link!==this.peers.get(id))return
        if(!this.host&&p.type==='event'){
          const seq=Number(p.id)
          if(!Number.isSafeInteger(seq)||seq<=this.incoming||!p.data)return
          this.incoming=seq
          this.receive(id,p.data as Packet)
        }else this.receive(id,p)
      },()=>{
        if(this.stopped||link!==this.peers.get(id))return
        this.tries.delete(id)
        if(this.host)void this.request('connected',{peer:id,generation}).catch(()=>{})
        this.opened(id);this.changed()
      })
      this.peers.set(id,link)
      if(!this.host)await link.remote(info.signal!)
      const signal=await link.local()
      if(!this.stopped)await this.request(this.host?'offer':'answer',{peer:id,generation,signal})
    }catch{this.warning='再接続中…'}finally{this.waiting.delete(id)}
  }
  send(data:Packet,fast=false,only?:string){
    const packet=fast||!this.host?data:{type:'event',id:++this.serial,data}
    for(const [id,l] of this.peers)if(!only||id===only)l.send(packet,fast)
  }
  complete(){
    this.ended=true
    clearTimeout(this.timer)
  }
  close(){
    if(this.stopped)return
    this.stopped=true
    clearTimeout(this.timer);clearInterval(this.pulse)
    for(const c of this.peers.values())c.close()
    this.peers.clear()
    if(this.room&&(!this.ended||this.host))void this.request('leave').catch(()=>{})
  }
}
