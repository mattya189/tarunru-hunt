// Drives the real battle via BattleInput. No HP, combat clocks or boss actions are changed.
export function kokkoDriver(b) {
  const {p,m}=b
  const keys=new Set(), rolls=new Set()
  let charge=false,release=false,cancel=false,guard=false,x=0,y=0,expect=0,chargingAt=0,potionAt=-1,wasGuard=false
  const input={
    movement(out){out.x=x;out.y=y},
    take(key){return keys.delete(key)},has(key){return keys.has(key)},
    held(key){return key==='charge'?charge:key==='guard'?guard:keys.has(key)},
    clearCombatBuffer(){keys.clear()},cancelGestures(){},updateGestures(){},
    takeChargeCancel(){const r=cancel;cancel=false;return r},takeChargeRelease(){const r=release;release=false;return r},
  }
  const move=(dx,dz,yaw,m=1)=>{
    const len=Math.hypot(dx,dz)
    if(len<.001)return
    x=(-Math.cos(yaw)*dx+Math.sin(yaw)*dz)/len*m
    y=(-Math.sin(yaw)*dx-Math.cos(yaw)*dz)/len*m
  }
  const range=(v)=>Math.hypot(p.x-v.x,p.z-v.z)
  const yawTo=(a,c)=>Math.atan2(c.x-a.x,c.z-a.z)
  function next(yaw) {
    keys.clear();x=y=0;guard=false
    if(b.outcome)return input
    const a=b.action, id=b.kokkoPhase, d=range(m), canRoll=b.playerState==='free'||b.playerState==='charge'||b.playerEvadeDelay<=.016
    const toward=()=>move(m.x-p.x,m.z-p.z,yaw)
    const away=()=>move(p.x-m.x,p.z-m.z,yaw)
    const sidestep=angle=>{
      const rx=Math.cos(angle),rz=-Math.sin(angle),xRel=p.x-(a?.from.x??m.x),zRel=p.z-(a?.from.z??m.z)
      const side=(rx*xRel+rz*zRel>=0?1:-1)
      move(rx*side,rz*side,yaw)
    }
    const dodge=(key)=>{
      if(canRoll && b.stamina>=20 && !rolls.has(key)){keys.add('dodge');rolls.add(key);charge=false;return true}
      return false
    }
    const charged=()=>{
      if(b.playerState==='free'&& !charge){keys.add('charge');charge=true;chargingAt=b.elapsed;return}
      if(b.playerState==='charge'&&b.elapsed-chargingAt>1.17){charge=false;release=true}
    }
    if(charge&&b.playerState!=='charge'&&b.elapsed-chargingAt>.22) charge=false
    if(b.hp<88&&b.remainingPotions&&b.playerState==='free'&&((id==='recovery'&&b.recovery>1.30)||(id==='tail'&&a.t>a.wind+.28&&d>6.8)||d>13)&&b.elapsed-potionAt>3) {
      keys.add('potion');potionAt=b.elapsed;return input
    }
    if(a){
      const t=a.t,w=a.wind,post=t-w, angle=yawTo(a.from,p)
      if(id==='charge'){
        const fx=Math.sin(a.yaw),fz=Math.cos(a.yaw)
        const lateral=Math.abs((p.x-a.from.x)*fz-(p.z-a.from.z)*fx)
        const along=(p.x-m.x)*fx+(p.z-m.z)*fz
        if(lateral<2.65){
          sidestep(a.yaw)
          if(a.trail && along>-.2 && along<3.5) dodge(a)
        } else if(a.pass===2&&a.trail&&d>4.9 && range(a.goal)>2.7) move(a.goal.x-p.x,a.goal.z-p.z,yaw)
        if(b.mimic&&b.mimic.canSummon(b.elapsed)&&!a.trail&&d<5.4)keys.add('skill')
      } else if(id==='rain'){
        const side=b.elapsed%5<2.5?1:-1
        move((p.z-m.z)*side,-(p.x-m.x)*side,yaw)
        if(a.goal&&range(a.goal)<1.5&&post>.8) dodge(a)
      } else if(id==='kick'||id.endsWith('Drop')){
        const impact=w+(id==='kick'?.71:.93)
        if(t>w*.41&&t<impact+.48) {
          const angle=a.yaw+(range(a.goal)<.03?.5:0);sidestep(angle)
          if(range(a.goal)>2.3)move(p.x-a.goal.x,p.z-a.goal.z,yaw)
        }
        if(t>impact-.17&&t<impact+.06&&range(a.goal)<2.97) dodge(a)
        const burst=impact+(id==='kick'?.20:id==='poisonDrop'?.15:.44)
        const shockTime=burst+Math.max(0,range(a.goal)-.42)*.39/(id==='kick'?7.2:id==='poisonDrop'?5.7:6.3)
        if(range(a.goal)<7.15&&t>shockTime-.115&&t<shockTime+.035) dodge(a.marks)
        if(t>impact+.43&&d>2.55)toward()
      } else if(id==='ultimate'||id==='cry'||id==='dust'||id==='swap'){
        const speed=id==='ultimate'?24:id==='dust'?23:20
        const time=w+(range(a.from)-.47)/speed
        if(id==='ultimate'&&t<time-.17&&t>w-.7) away()
        if(t>=time-.13&&t<time+.15){sidestep(angle);dodge(a)}
        if(id==='cry'&&d>5&&t>time+.13)toward()
      } else if(id==='magnet'){
        if(post>-.08&&post<.85){away();if(b.goldOn&&post>.03)dodge(a)}
        else if(d<3.7&&post>.43&&post<1.21)guard=true
      } else if(id==='tail'){
        if(d<4.3&&t>w-.1&&t<w+1.21){
          if(b.mimic) guard=(t>w-.09&&t<w+.04)||(t>w+.43&&t<w+.62)||(t>w+1.03&&t<w+1.25)
          else {away();if(t>w+.72 && t<w+1.20 && d<3.9)dodge(a)}
        }
        if(d>4.4&&t>w+.48&&t<w+1.28) away()
        if(t>w+.61&&t<w+1.26&&!b.mimic) away()
        if(t>w+1.22&&t<w+1.38+range(a.from)/25.2) {
          guard=true
          if(!b.mimic&&t>w+1.24+range(a.from)/25.2) {sidestep(angle);if(dodge(a.marks))guard=false}
        }
      } else if(id==='scratch'){
        if(d<3.85 && t>w-.20 && t<w+.20){
          if(b.playerState==='charge'){cancel=true;charge=false;release=false}
          guard=true
          if(!b.mimic && b.playerState==='swing' && t>w-.18 && t<w+.05){sidestep(angle);dodge(a)}
        }
        else if(t>w+.19&&d<3.4&&b.playerState==='free')keys.add('attack')
      }
      expect=b.elapsed
    } else if(id==='recovery'){
      if(d>2.82&&b.playerState!=='charge')toward()
      if(b.mimic&&b.mimic.canSummon(b.elapsed)&&d<4.25&&b.playerState==='free')keys.add('skill')
      else if(d<3.48 && (b.recovery>1.63 || charge)) charged()
      else if(d<3.25&&b.playerState==='free'&&!charge&&b.recovery>.51)keys.add('attack')
    } else {
      if(d>2.81)toward()
      if(d<3.1&&b.playerState==='free'&&b.elapsed>1.8&&b.elapsed-expect>.14&&!b.goldOn)keys.add('attack')
    }
    if(b.playerState==='charge'&&charge&&b.elapsed-chargingAt>1.18){release=true;charge=false}
    if(guard&&!wasGuard)keys.add('guard')
    wasGuard=guard
    return input
  }
  return {next}
}
