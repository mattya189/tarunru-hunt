import {BurrowingRoot} from './burrowing-root'
import {TerrainVisuals} from '../terrain/visuals'
import {lerpKnots,type Point,type WoodContext,type WoodEffect} from './types'
type Line=Point&{dx:number;dz:number;width:number;length:number;fire:number;speed:number;hit:boolean}
const V=(a:Point,b:Point,t:number)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t})
export function rootStats(l:number,u=40){const v=(...a:number[])=>lerpKnots(l,u,a)
 return {interval:v(22,20,19,18),count:l>=1000?4:l>=500?3:2,warning:2.3,width:v(1.4,1.7,1.9,2.2),length:v(6,7,8.5,10),speed:v(7,8,9,10),damage:Math.round(v(20,24,28,32)),gap:v(1.3,1.2,1.1,1),head:v(1.5,1.65,1.8,2)}}
export function createRoot(c:WoodContext):WoodEffect {
 const s=rootStats(c.level,c.unlock),fx=new TerrainVisuals(c.scene,c.arena),wood=new BurrowingRoot(fx.root,c.arena);fx.root.name='wood-root'
 let lines:Line[]=[],age=0,next=3,clock=0,cycles=0,deferrals=0,missed=0,started=false,globalHit=-9,route:Point[]=[],turnAt=0,waited=0
 // Distance from an offset point on a ray to the first arena boundary.
 function edge(l:Line,lateral=0){
   const x=l.x-l.dz*lateral,z=l.z+l.dx*lateral,r=c.arena.radius
   if(c.arena.data.boundary==='square'){
     const tx=Math.abs(l.dx)<1e-8?Infinity:((l.dx>0?r:-r)-x)/l.dx
     const tz=Math.abs(l.dz)<1e-8?Infinity:((l.dz>0?r:-r)-z)/l.dz
     return Math.max(0,Math.min(tx,tz))
   }
   const along=x*l.dx+z*l.dz
   return Math.max(0,-along+Math.sqrt(Math.max(0,along*along+r*r-x*x-z*z)))
 }
 const finish=(l:Line)=>Math.max(l.length,edge(l,-l.width*.5),edge(l,l.width*.5))
 const ends=(l:Line)=>l.fire+(finish(l)+s.head)/l.speed
 function inside(p:Point,l:Line,t:number,r:number){const h=(t-l.fire)*l.speed;if(h<0||h>finish(l)+s.head)return false
   const x=p.x-l.x,z=p.z-l.z,d=x*l.dx+z*l.dz,w=z*l.dx-x*l.dz
   return Math.abs(w)<=l.width/2+r&&d>=Math.max(0,h-s.head)-r&&d<=Math.min(h,edge(l,Math.max(-l.width/2,Math.min(l.width/2,w))))+r
 }
 function layout(count:number):boolean{
   const start={x:c.b.p.x,z:c.b.p.z},base=Math.atan2(c.b.m.z-start.z,c.b.m.x-start.x)+c.rng()*.5-.25
   const safeSpeed=Math.min(3.75,c.b.weapon.walk*.63)
   for(let k=0;k<14;k++){
    const a=base+(k===0?0:Math.ceil(k/2)*(k%2?1:-1)*.35),dx=Math.cos(a),dz=Math.sin(a),nx=-dz,nz=dx
    const p=(f:number,h:number)=>({x:start.x+dx*f+nx*h,z:start.z+dz*f+nz*h})
    const side=s.width*.5+.96,exit=p(0,side),back=p(.1,-.1)
    if(!c.path(start,exit,.57)||!c.path(exit,back,.57))continue
    const l:Line[]=[]
    for(let i=0;i<count;i++){
      const skew=c.level>=500&&i===1 ? .66 : 0,reverse=c.level>=750&&(i===1||i===3)?-1:1
      const xdir=Math.cos(a+skew)*reverse,zdir=Math.sin(a+skew)*reverse
      const mid=i===0?start:i===1?p(0,side+.15):i===2?p(.3,-side-1):p(0,side+.8)
      const delay=i===0?0:i*(s.gap+.16)
      const line={x:mid.x-xdir*s.length*.45,z:mid.z-zdir*s.length*.45,dx:xdir,dz:zdir,width:s.width,length:0,fire:s.warning+delay,speed:s.speed,hit:false}
      if(!c.fits(line,s.width*.5+.12))break
      line.length=edge(line);l.push(line)
    }
    // Roots burrow under scenery; only the local launch and escape paths must be walkable.
    if(l.length!==count)continue
    const go=.40,travel=side/safeSpeed,ret=s.warning+(s.length*.45+s.head+.65)/s.speed
    const until=Math.max(...l.map(ends))
    let safe=true;for(let t=0;t<=until+.08;t+=.04){
      const loc=t<go?start:t<go+travel?V(start,exit,(t-go)/travel):t<ret?exit:t<ret+travel?V(exit,back,(t-ret)/travel):back
      if(l.some(g=>inside(loc,g,t,.56))){safe=false;break}
    }
    if(!safe)continue
    lines=l;route=[start,exit,back];turnAt=ret;return true
   }return false
 }
 function draw(){
  fx.quality(c.low);fx.begin();wood.begin()
  // Once a wave reaches the player it no longer owns the next warning's emphasis.
  const activeIndex=lines.findIndex(g=>age<g.fire+(s.length*.45+s.head)/g.speed)
  lines.forEach((g,i)=>{
   const head=(age-g.fire)*g.speed,limit=finish(g),lo=Math.max(0,Math.min(limit,head-s.head)),hi=Math.max(0,Math.min(limit,head))
   const h=(d:number,w=0)=>{const f=Math.min(d,edge(g,w));return {x:g.x+g.dx*f-g.dz*w,z:g.z+g.dz*f+g.dx*w}}
   const segment=(a:number,b:number,w:number,color:number,fill:boolean)=>{if(b<=a)return
     const n=Math.max(1,Math.ceil((b-a)/1.05))
     for(let j=0;j<n;j++){
       const p=a+(b-a)*j/n,q=a+(b-a)*(j+1)/n
       const al=h(p,-w),ar=h(p,w),bl=h(q,-w),br=h(q,w)
       fx.strip(al.x,al.z,ar.x,ar.z,bl.x,bl.z,br.x,br.z,color,fill,j===0||j===n-1)
     }
   }
   if(head>limit+s.head+g.speed*.8)return
   // A dark forked seam and splinters remain after the moving contact front.
   for(let d=.25;d<Math.min(lo,g.length);d+=c.low?1.48:.95){
      const wiggle=Math.sin(d*2.4+i)*.22,q=h(d,wiggle),r=h(d+.48,-wiggle*.6),end=h(d+.23,.35+Math.abs(wiggle))
      fx.line(q.x,q.z,r.x,r.z,0x806747);fx.line(q.x,q.z,end.x,end.z,0x684a36)
   }
   if(hi<limit){
     const width=g.width*.5
     if(i===activeIndex)segment(hi,limit,width,0xffd26d,false)
     else for(let d=hi;d<limit;d+=1.34)segment(d,Math.min(limit,d+.69),width,0xd1b6a4,false)
     for(let d=hi+.28;d<g.length-.85;d+=c.low?4.8:3.25){
       const q=h(d);fx.arrow(q.x,q.z,g.dx,g.dz,.76,0xffecc7)
     }
     for(let n=0;n<=i;n++){const q=h(.28+n*.28);fx.line(q.x+g.dz*g.width*.62,q.z-g.dx*g.width*.62,q.x+g.dz*(g.width*.62+.28),q.z-g.dx*(g.width*.62+.28),0xfff2ca)}
   }
   if(hi>lo){
     segment(lo,hi,g.width*.5,0xcd8543,true)
     wood.wave(g,g.dx,g.dz,Math.min(g.length,lo),Math.min(g.length,hi),head,s.head,g.width,c.low,i)
     const n=c.low?3:7
     for(let j=0;j<n;j++){
       const u=((age-g.fire)*2+j*.137)%1,d=Math.max(lo,Math.min(hi-.12,head-u*s.head))
       const q=h(d,Math.sin(j*2.39+i)*g.width*.34*u)
       if(c.arena.edgeDistance(q.x,q.z)>.1)fx.stone(q.x,q.z,.12+Math.sin(u*Math.PI)*.64,.06+.055*(1-u),.13,0xc79557,i+j*.81+u,u*.9)
     }
   }
  });wood.end();fx.end()
 }

 function cancel(){lines=[];route=[];age=0;next=clock+Math.min(5,s.interval);waited=0;draw()}
 return {step(dt){clock+=dt;if(!lines.length){if(clock>=next){let ok=false
     for(let n=s.count;n>=1;n--)if(layout(n)){ok=true;break}
     if(!ok){if(++waited>=3){missed++;waited=0;next=clock+s.interval}else{deferrals++;next=clock+1.4}return}
     age=0;cycles++;waited=0;next=clock+s.interval;c.say(started?'樹根暴走 · 刻みの順に根が走る':'通過した跡は安全');started=true
   }}else{age+=dt;for(const l of lines)if(!l.hit&&inside(c.b.p,l,age,.38)){l.hit=true;if(clock-globalHit>.9){globalHit=clock;c.playerHit(l,s.damage,'樹根暴走')}}
   if(lines.every(l=>age>ends(l)+1)){lines=[];route=[]}}
   draw()},cancel,dispose(){lines=[];route=[];wood.dispose();fx.dispose()},snapshot(){return {stage:!lines.length?'idle':age<s.warning?'warning':'active',age,lines:lines.map(g=>({...g})),route:route.map(q=>({...q})),turnAt,cycles,next,deferrals,missed,stats:s}}}
}
