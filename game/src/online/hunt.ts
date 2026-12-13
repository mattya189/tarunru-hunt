import {Vector3} from 'three'
import {Battle} from '../battle'
import {Controls,actions,type Action} from '../input'
import {flatDistance} from '../math'
import type {Effects} from '../effects'
import {raids,scaling,type Profile} from './catalog'
import {Network,type Member,type Packet} from './network'
import {Stage,blend,transform,q,xyz,type Mark} from './visuals'

const step=1/30
const stats=()=>({damage:0,taken:0,guards:0,dodges:0,heals:0,status:0,parts:0,deaths:0,best:0})
export type Result={win:boolean,seconds:number,boss:string,players:{profile:Profile,stats:ReturnType<typeof stats>}[]}
function seat(member:Member,b:Battle){
  const c=new Controls()
  c.flareInput=b.flare?a=>b.captureFlareInput(a,c.held('attack')):undefined
  c.captureReaper=button=>b.reaperIntent(button)
  c.greatswordMode=b.isGreatsword;c.reaperMode=!!b.reaper;c.mimicMode=!!b.mimic;c.pranksterMode=!!b.prankster
  c.tachiMode=!!b.tachi;c.sniperMode=b.sniper;c.tamaMode=b.naganotama
  return {id:member.id,profile:member.profile,b,c,stats:stats(),down:0,away:false,status:'',threat:0,shots:0,
    edge:0,seq:0,last:performance.now(),yaw:0,lastEvade:-1,spawn:b.p.clone(),mark:0,core:0}
}
type Seat=ReturnType<typeof seat>
type Vital=ReturnType<Hunt['vitals']>
type Frame=ReturnType<Hunt['snapshot']>
const ranged=(b:Battle)=>!!(b.flare||b.naganotama||b.sniper||b.prankster)
const alive=(s:Seat)=>!s.away&&!s.down&&s.b.hp>0
export class Hunt{
  seats:Seat[]
  me:Seat
  stage:Stage
  tick=0
  deaths=0
  done=false
  private clock=0
  private bossClock=0
  private acc=0
  private target?:Seat
  private since=0
  private lastVital=''
  private vitalTick=-1
  private lastFrame?:Frame
  private frameAt=0
  private move={x:0,y:0}
  private held=new Set<Action>()
  private respawning=false
  private edges=0
  private seq=0
  private history:{seq:number,dx:number,dz:number}[]=[]
  private lastInput=0
  private lastMove=''
  private raid
  private phase=0
  private barrier=0
  private nextWave=6
  private warnings:{point:Vector3,at:number,r:number}[]=[]
  private message=''
  private nextSync=0
  private baseline?:Frame
  private guestBaseline?:Frame
  private networkAt=performance.now()
  constructor(readonly boss:Battle,players:Battle[],readonly members:Member[],readonly input:Controls,
      readonly net:Network,readonly fx:Effects,readonly finish:(result:Result)=>void,readonly abort:(message:string)=>void){
    this.raid=raids.get(boss.monster.data.id)
    const s=scaling[players.length-2]
    this.stage=new Stage(net.host,boss,players,fx)
    this.seats=players.map((b,i)=>{
      const p=seat(members[i],b)
      p.spawn.x+=(i-(players.length-1)/2)*1.65
      b.field.resolve(p.spawn,.44);b.p.copy(p.spawn)
      b.coop={boss,damageScale:s.damage,shieldUntil:0,defenseLead:0,
        attack:()=>{p.threat+=22;p.shots++},
        guard:()=>{p.stats.guards++},heal:()=>{p.stats.heals++;p.threat+=55},
        dodge:()=>{if(this.clock-p.lastEvade>.55){p.stats.dodges++;p.lastEvade=this.clock}},
        taken:n=>{p.stats.taken+=n},
        modify:(damage,periodic)=>{
          if(this.barrier>this.clock){
            if(p.core>0){
              const contribution=Math.min(damage,p.core)
              p.core-=contribution;p.stats.parts+=contribution
              if(!p.core)this.fx.ring(b.p,.5,3,.42,0x81ffcf)
            }
            return Math.max(1,Math.round(damage*.22))
          }
          return periodic?Math.max(1,Math.round(damage/s.resist)):damage
        },
        afflict:()=>p.stats.status++,
        hit:n=>{
          p.stats.damage+=n;p.stats.best=Math.max(p.stats.best,n);p.threat+=n
        }}
      return p
    })
    this.me=this.seats.find(m=>m.id===net.room!.self)!
    boss.partySize=players.length
    boss.party=()=>this.seats.filter(alive).map(p=>p.b)
    input.edge=(action,down)=>{
      if(action==='pause'||this.done||this.me.down)return
      if(down)this.held.add(action);else this.held.delete(action)
      if(!net.host)net.send({type:'edge',seq:++this.edges,action,down,time:performance.now()})
    }
    if(!net.host&&this.me.b.flare)input.flareInput=()=>false
  }
  get view(){return this.me.down?this.seats.find(alive)?.b??this.me.b:this.me.b}
  get notice(){return this.message||this.boss.callout}
  get lag(){return Math.round(Math.max(0,...[...this.net.peers.values()].map(p=>p.rtt)))}
  get seconds(){return this.tick*step}
  lock(index:number){
    const m=this.boss.coopModels[index]
    if(!m)return
    if(this.net.host)this.me.b.selectLockTarget(m,true)
    else this.net.send({type:'lock',index})
  }
  private choose(living:Seat[]){
    const committed=['windup','attack','rage'].includes(this.boss.bossState)
    if(this.target&&living.includes(this.target)&&(committed||this.clock-this.since<4.2))return this.target
    if(committed&&this.target&&this.seats.includes(this.target))return this.target
    let best=-Infinity,next=living[0]
    for(const p of living){
      if(living.length>1&&this.target===p)continue
      const d=flatDistance(p.b.p,this.boss.m)
      const cluster=living.filter(o=>flatDistance(o.b.p,p.b.p)<4).length
      const score=p.threat+Math.min(p.shots,8)*8+cluster*24+110/(1+d*.25)+
        (1-p.b.hp/p.b.weapon.hp)*60+(p.b.drinking?90:p.b.playerState==='charge'?38:0)+
        (ranged(p.b)?Math.min(70,d*4):0)+Math.min(150,12*(this.clock-p.mark))
      if(score>best){next=p;best=score}
    }
    this.since=this.clock;next.mark=this.clock;this.target=next
    return next
  }
  private gimmick(living:Seat[]){
    const raid=this.raid
    if(!raid)return
    const time=this.clock,hp=this.boss.bossHp/this.boss.monster.data.hp
    if(!this.barrier&&hp<=raid.phases[this.phase]){
      this.phase++;this.barrier=time+11
      living.slice(0,raid.cores(living.length)).forEach(p=>p.core=raid.breakDamage)
    }
    this.message=''
    if(this.barrier){
      const cores=living.filter(p=>p.core>0)
      this.message='共鳴障壁　残り'+cores.length+'核　各自で本体を攻撃！'
      if(!cores.length||time>=this.barrier){
        if(cores.length)for(const p of living)p.b.coopImpact(raid.burst,this.boss.m,'共鳴崩壊')
        this.barrier=0;this.seats.forEach(p=>p.core=0)
      }
    }
    if(time>=this.nextWave){
      this.nextWave=time+raid.interval-this.phase*1.5-(time>raid.enrageAt?2:0)
      for(const p of living){
        const packed=living.some(o=>o!==p&&flatDistance(o.b.p,p.b.p)<3)
        this.warnings.push({point:p.b.p.clone(),r:packed?3.6:2.6,at:time+1.55})
      }
    }
    if(this.warnings.length)this.message='分散攻撃　赤い輪から離れろ！'
    for(const w of this.warnings)if(time>=w.at){
      this.fx.burst(w.point,0xff5463,true)
      for(const p of living)if(flatDistance(p.b.p,w.point)<=w.r&&p.b.coopImpact(22,w.point,'共鳴波')==='hit')p.b.reverseMovement=1.2
    }
    this.warnings=this.warnings.filter(w=>w.at>time)
  }
  private simulate(yaw:number){
    this.clock=++this.tick*step
    const now=performance.now()
    for(const p of this.seats){
      const b=p.b
      p.threat*=.994;p.shots*=.99
      p.away=p!==this.me&&!this.net.peers.get(p.id)?.ready
      if(p.down&&this.clock>=p.down){
        p.down=0;b.elapsed=this.clock;b.coopRespawn();b.p.copy(p.spawn);p.c.clear()
        if(p===this.me)this.input.clear()
      }
      if(!alive(p)){b.hunter.root.visible=!p.away;if(p.down)b.hunter.pose('down',1,step,0,0);continue}
      b.hunter.root.visible=true
      if(p!==this.me&&now-p.last>900)p.c.clear()
      const c=p===this.me?this.input:p.c
      b.elapsed=this.clock-step
      b.update(step,c,p===this.me?yaw:p.yaw)
      c.endFrame()
      if(this.boss.outcome==='victory')break
    }
    const living=this.seats.filter(alive)
    const target=living.length?this.choose(living):undefined
    if(target&&!this.boss.outcome){
      const dt=step*scaling[this.seats.length-2].tempo
      this.bossClock+=dt
      this.boss.coopStep(target.b,dt,this.bossClock)
      this.gimmick(living)
    }else if(!target)this.target=undefined
    for(const p of this.seats){
      const b=p.b
      if(!p.down&&b.hp<=0){
        p.stats.deaths++;this.deaths++;p.down=this.clock+8
        b.outcome=null;p.c.clear();if(p===this.me)this.input.clear()
      }
      b.bossHp=this.boss.bossHp;b.rage=this.boss.rage;b.bossState=this.boss.bossState;b.bossYaw=this.boss.bossYaw
      b.callout=this.notice
      b.coopHealth=this.boss.coopAux
      const notice=this.boss.coopStatus?.(b)??(p===target?this.boss.statusNotice:'')
      b.coopDisplay={rage:this.boss.rageLabel,resource:this.boss.bossResource,attention:this.boss.attentionLevel,
        notice,mud:p===target?this.boss.mudSeconds:0,binding:p===target?this.boss.dodgeLockSeconds:0,darkness:this.boss.fieldDarkness}
      p.status=p.core?'核心 '+p.core:b.reverseMovement>0?'反転':notice.split(' / ')[0]
    }
    if(this.deaths>=3||this.boss.outcome==='victory'){
      const result:Result={win:this.deaths<3,seconds:this.seconds,boss:this.boss.questData.name,
        players:this.seats.map(p=>({profile:p.profile,stats:p.stats}))}
      this.done=true;this.sendResult(result)
      this.finish(result)
    }
  }
  private vitals(){
    return {t:this.tick,hp:this.boss.bossHp,rage:this.boss.rage,deaths:this.deaths,phase:this.phase,aux:this.boss.coopAux,targets:this.boss.coopTargets,state:this.boss.bossState,
      players:this.seats.map(p=>[p.b.hp,p.b.remainingPotions,q(p.down),Number(p.away),p.status,this.boss.coopModels.indexOf(p.b.selectedLockTarget!)] as const)}
  }
  private marks(){
    const marks:Mark[]=this.warnings.map(w=>[xyz(w.point),w.r,0xff3845])
    if(this.barrier)marks.push([xyz(this.boss.m),3.4,0x69dafa])
    for(const {b,core} of this.seats){
      if(core)marks.push([xyz(b.p),1,0x62e9ff])
      if(!this.net.host)continue
      if(b.coopZone)marks.push([xyz(b.coopZone.center),q(2+4*b.tamaFieldSeconds/5),0xbd65ff])
      for(const shot of b.coopShots)if(shot.left>0)marks.push([xyz(shot.position),-.22,0xc770ff])
      for(const v of b.flare?.projectiles??[])marks.push([xyz(v),-.17,0xff962d])
      for(const v of b.mimic?.shots??[])if(v.age>=0)marks.push([xyz(v.model.position),-.35,0x7fffaa])
      if(b.prankster?.mark)marks.push([xyz(b.prankster.marker.position),-.18,0xffbe32])
    }
    return marks
  }
  private snapshot(){
    return {t:this.tick,models:this.boss.coopModels.map(m=>m.root.parent?transform(m.root):[0,0,0,0,0]),state:this.boss.bossState,
      notice:this.notice,poses:this.stage.capture(),marks:this.marks(),
      players:this.seats.map(({b,seq})=>[transform(b.hunter.root),seq,b.playerState,q(b.coopTime),q(b.stamina),q(b.chargeValue),
        b.coopGuard,q(b.skillCooldown),b.flare?.energy,b.reaper?.soul,b.mimic?.points,b.tachi?.ki,b.coopCooldowns,b.coopDisplay,q(b.reverseMovement)] as const)}
  }
  sendResult(result:Result,id?:string){
    this.net.send({type:'end',result,state:this.snapshot(),v:this.vitals()},false,id)
  }
  resync(id:string){
    const seat=this.seats.find(p=>p.id===id)
    if(seat){seat.c.clear();seat.last=performance.now()}
    this.baseline=undefined;this.net.send({type:'full',state:this.snapshot(),v:this.vitals()},false,id)
  }
  private sync(){
    const v=this.vitals(),key=JSON.stringify({...v,t:0})
    if(key!==this.lastVital||this.tick%30===0){this.net.send({type:'vital',v});this.lastVital=key}
    const effects=this.stage.drain()
    if(effects.length)this.net.send({type:'fx',effects})
    if(this.tick<this.nextSync)return
    const state=this.snapshot()
    this.stage.paint(state.marks.filter(m=>m[2]===0xff3845||m[2]===0x69dafa||m[2]===0x62e9ff))
    // Each delta references a reliable keyframe. Lost deltas never become dependencies.
    if(!this.baseline||state.t-this.baseline.t>=30){
      this.baseline=state
      this.net.send({type:'base',state})
    }else {
      const delta:Partial<Frame>={...state}
      for(const k of ['models','marks','state','notice','poses'] as const)
        if(JSON.stringify(state[k])===JSON.stringify(this.baseline[k]))delete delta[k]
      this.net.send({type:'frame',base:this.baseline.t,state:delta},true)
    }
    this.nextSync=this.tick+([...this.net.peers.values()].some(l=>l.rtt>230||l.loss>.1)?3:2)
  }
  receive(id:string,p:Packet){
    if(this.done)return
    const now=performance.now()
    if(this.net.host){
      const s=this.seats.find(m=>m.id===id),link=this.net.peers.get(id)
      if(!s||!link||s===this.me||s.down)return
      const seq=Number(p.seq)
      if(p.type==='edge'&&Number.isSafeInteger(seq)&&seq>s.edge&&actions.includes(p.action as Action)&&typeof p.down==='boolean'){
        s.edge=seq;s.last=now
        const age=link.rtt?now-(Number(p.time)-link.offset):0
        if(p.down&&(!Number.isFinite(age)||age>600||age< -500))return
        if(p.down&&(p.action==='dodge'||p.action==='guard'))s.b.coop!.defenseLead=Math.max(0,Math.min(.09,age/1000,link.rtt/1500))
        s.c.remote(p.action as Action,p.down)
      }
      if(p.type==='lock'&&Number.isSafeInteger(p.index)){
        const target=this.boss.coopModels[Number(p.index)]
        if(target)s.b.selectLockTarget(target,true)
      }
      if(p.type==='move'&&Number.isSafeInteger(seq)&&seq>s.seq){
        const x=Number(p.x),y=Number(p.y),yaw=Number(p.yaw)
        if(!(Math.hypot(x,y)<=1.02&&Math.abs(yaw)<10000))return
        s.last=now;s.seq=seq;s.yaw=yaw
        const size=Math.max(1,Math.hypot(x,y))
        s.c.remoteMove={x:x/size,y:y/size}
        if(!p.active)s.c.clear()
      }
      return
    }
    if(id!==this.net.room!.host)return
    // Only present host snapshots whose shape matches the admitted roster.
    if(p.v&&(!Array.isArray((p.v as Vital).players)||(p.v as Vital).players.length!==this.seats.length))return
    if(p.state&&(!Array.isArray((p.state as Frame).players)||(p.state as Frame).players.length!==this.seats.length))return
    this.networkAt=now
    if(p.type==='fx'){this.stage.replay(p.effects as ReturnType<Stage['drain']>);return}
    const v=p.v as Vital
    if(v&&v.t>=this.vitalTick){
      this.vitalTick=v.t;this.deaths=v.deaths;this.boss.bossHp=v.hp;this.boss.rage=v.rage;this.phase=v.phase
      v.players.forEach(([hp,n,down,away,status,lock],i)=>{
        const s=this.seats[i],b=s.b
        b.bossHp=v.hp;b.rage=v.rage;b.hp=hp;b.remainingPotions=n;s.down=down;s.away=!!away;s.status=status
        if(s===this.me&&down&&!this.respawning){this.held.clear();this.input.clear();this.history=[]}
        if(s===this.me)this.respawning=!!down
        b.coopHealth=v.aux
        b.coopTargetList=v.targets.map(i=>this.boss.coopModels[i]).filter(Boolean)
        b.coopView(b.playerState,b.coopTime,b.coopGuard,this.boss.coopModels[lock])
      })
    }
    if(p.type==='full'){
      for(const action of this.held)if(action==='attack'||action==='guard'||action==='charge')
        this.net.send({type:'edge',seq:++this.edges,action,down:true,time:performance.now()})
    }
    if(p.type==='base')this.guestBaseline=p.state as Frame
    if(p.type==='frame'&&(!this.guestBaseline||this.guestBaseline.t!==p.base))return
    const state=p.type==='frame'?{...this.guestBaseline,...p.state as Frame}:p.state as Frame
    if(state&&state.t>=this.tick){
      if(p.type==='full'){this.history=[];this.lastFrame=undefined}
      this.tick=state.t;this.boss.bossState=state.state;this.message=state.notice
      this.stage.replay(state.poses,this.view);this.stage.paint(state.marks)
      for(const [i,[pos,seq,action,time,stamina,charge,guard,skill,energy,soul,points,ki,cooldowns,display,reverse]] of state.players.entries()){
        const s=this.seats[i],b=s.b
        b.elapsed=this.seconds;b.callout=this.message;b.bossState=state.state
        b.stamina=stamina;b.chargeValue=charge;b.coopView(action,time,guard,b.selectedLockTarget);b.coopCooldowns=cooldowns
        b.coopDisplay=display;b.reverseMovement=reverse
        b.coopGauges(skill,energy,soul,points,ki)
        if(s===this.me){
          this.history=this.history.filter(h=>h.seq>seq)
          if(action==='free'&&!guard)for(const h of this.history){pos[0]+=h.dx;pos[2]+=h.dz}
        }
      }
      this.lastFrame=state;this.frameAt=now
    }
    if(p.type==='end'){this.done=true;this.finish(p.result as Result)}
  }
  private predict(yaw:number){
    this.input.movement(this.move)
    const {x,y}=this.move,b=this.me.b,time=performance.now()
    if(document.hidden)this.held.clear()
    const key=[q(x),q(y),q(yaw),...this.held].join(',')
    if(key!==this.lastMove||time-this.lastInput>160||x||y){
      this.lastMove=key;this.lastInput=time
      this.net.send({type:'move',x:q(x),y:q(y),yaw:q(yaw),seq:++this.seq,active:!document.hidden},true)
    }
    if(!this.me.down&&b.playerState==='free'&&!b.coopGuard){
      const speed=b.weapon.walk*step*(b.reverseMovement>0?-1:1)
      const dx=(-Math.cos(yaw)*x-Math.sin(yaw)*y)*speed
      const dz=(Math.sin(yaw)*x-Math.cos(yaw)*y)*speed
      if((dx||dz)&&!b.field.blocksGround(b.p.x+dx,b.p.z+dz,.44)){
        this.history.push({seq:this.seq,dx,dz});if(this.history.length>5)this.history.shift()
        b.p.x+=dx;b.p.z+=dz
      }
    }
    this.input.endFrame()
  }
  frame(dt:number,yaw:number){
    if(this.done)return
    this.acc=Math.min(.2,this.acc+dt)
    while(this.acc>=step&&!this.done){
      this.acc-=step
      if(this.net.host){this.simulate(yaw);if(!this.done)this.sync()}
      else this.predict(yaw)
    }
    if(!this.net.host&&performance.now()-Math.max(this.networkAt,this.frameAt)>26500){this.abort('ホストの通信が途切れたため中断');return}
    if(!this.net.host&&this.lastFrame){
      const frame=this.lastFrame,a=1-Math.exp(-dt*24)
      frame.models.forEach((m,i)=>{
        const model=this.boss.coopModels[i]
        if(!model)return
        const root=model.root
        if(m[4]&&!this.boss.sceneModels.includes(model)&&root.parent!==this.stage.root)this.stage.root.add(root)
        blend(root,m,a)
      })
      frame.players.forEach(([pos],i)=>{
        const b=this.seats[i].b
        blend(b.hunter.root,pos,a);b.playerYaw=b.hunter.root.rotation.y;b.bossYaw=this.boss.monster.root.rotation.y
      })

    }
  }
  close(){this.input.edge=undefined;for(const model of this.boss.coopModels)if(model.root.parent===this.stage.root)model.root.removeFromParent()
    this.stage.close();this.boss.party=undefined}
}
