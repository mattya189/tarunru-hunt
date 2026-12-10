import {BoxGeometry,InstancedMesh,Object3D,Vector3,ConeGeometry,Group,Mesh,MeshBasicMaterial,MeshStandardMaterial,SphereGeometry} from 'three'
import {lerpKnots,type Point,type WoodContext,type WoodEffect} from './types'
type Phase='idle'|'grow'|'track'|'lock'|'extend'|'bite'|'retreat'
const TAU=2*Math.PI
export function biteScore(o:Point,a:number,w:number,l:number,p:Point,r=0){
  const dx=p.x-o.x,dz=p.z-o.z,s=Math.sin(a),c=Math.cos(a),f=dx*s+dz*c
  const x=Math.max(0,Math.abs(dx*c-dz*s)-w/2),z=Math.max(0,-f,f-l),d=x*x+z*z
  return r>0?d/(r*r):d<1e-10?0:Infinity
}
export function createPredator(c:WoodContext):WoodEffect{
 const k=(v:number[])=>lerpKnots(c.level,c.unlock,v),width=k([2.6,3,3.45,3.9]),length=k([5.2,5.7,6.1,6.6]),interval=k([26,23,22,21]),tracking=k([1.2,1.4,1.5,1.6]),pd=Math.round(k([24,28,32,36])),md=Math.round(k([30,36,42,48]))
 const root=new Group(),aim=new Group(),vine=new Group(),head=new Group(),decoy=new Group(),dots=new Group(),edges=new Group()
 const leaf=new MeshStandardMaterial({color:0x419044,roughness:.8}),lip=new MeshStandardMaterial({color:0x9d3f67}),ivory=new MeshBasicMaterial({color:0xffe5a4}),signal=new MeshBasicMaterial({color:0xffce71,depthWrite:false}),bark=new MeshStandardMaterial({color:0x314c39})
 const orb=new SphereGeometry(1,10,8),cone=new ConeGeometry(1,1,7),box=new BoxGeometry(1,1,1)
 function mesh(g:Group,geo:typeof orb|typeof cone|typeof box,mat:typeof leaf|typeof ivory,x:number,y:number,z:number,sx:number,sy:number,sz:number){const m=new Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);g.add(m);return m}
 // The resting rosette and snaking stalk are cosmetic. Never add a movement obstacle.
 const up=new Vector3(0,1,0),tmp=new Object3D(),prev=new Vector3(),nextP=new Vector3(),dir=new Vector3()
 const fleshy=new MeshStandardMaterial({color:0x7b374e,roughness:.67}),vein=new MeshStandardMaterial({color:0x9daf68,roughness:.78})
 function batch(parent:Group,g:typeof orb|typeof cone,m:typeof leaf|typeof ivory,n:number){
   const inst=new InstancedMesh(g,m,n);inst.frustumCulled=false;parent.add(inst);return inst
 }
 function pose(inst:InstancedMesh,i:number,x:number,y:number,z:number,sx:number,sy:number,sz:number,rx:number,ry:number,rz:number){
   tmp.position.set(x,y,z);tmp.rotation.set(rx,ry,rz,'YXZ');tmp.scale.set(sx,sy,sz);tmp.updateMatrix();inst.setMatrixAt(i,tmp.matrix)
 }
 root.add(aim,decoy);aim.add(vine,dots,edges);vine.add(head)
 const blades=batch(vine,orb,leaf,8),midribs=batch(vine,orb,vein,8),dormant=batch(decoy,orb,bark,6)
 for(let i=0;i<6;i++){const a=i*TAU/6;pose(dormant,i,.55*Math.sin(a),.24,.55*Math.cos(a),.28,.17,.70,-.10,a,0)}
 dormant.instanceMatrix.needsUpdate=true
 const stalk=batch(vine,orb,leaf,7),sepals=batch(head,orb,vein,4)
 for(let i=0;i<4;i++){const a=i*TAU/4;pose(sepals,i,.34*Math.sin(a),.22*Math.cos(a),-.35,.15,.15,.41,.36*Math.cos(a),-.36*Math.sin(a),a)}
 sepals.instanceMatrix.needsUpdate=true
 const upper=new Group(),lower=new Group();head.add(upper,lower)
 for(const [g,y,skin] of [[upper,1,lip],[lower,-1,leaf]] as const){
   mesh(g,orb,skin,0,y*.14,.44,.69,.21,.78)
   mesh(g,orb,fleshy,0,y*.025,.52,.60,.10,.68)
   const teeth=batch(g,cone,ivory,9)
   for(let i=0;i<9;i++){const a=-1.32+i*.33;pose(teeth,i,.57*Math.sin(a),-.075*y,.44+.65*Math.cos(a),.05,.19,.052,0,0,y===1?Math.PI:0)}
   teeth.instanceMatrix.needsUpdate=true
 }
 const fangs=batch(aim,cone,ivory,12)
 for(let i=0;i<12;i++){const side=i%2?1:-1,z=(Math.floor(i/2)+.5)*length/6;pose(fangs,i,side*(width/2-.09),.21,z,.07,.36,.13,0,0,side*.34)}
 fangs.instanceMatrix.needsUpdate=true
 for(let i=0;i<9;i++)mesh(dots,box,signal,0,.05,(i+.5)*length/9,.075,.014,length/16)
 for(const s of [-1,1])mesh(edges,box,signal,s*width/2,.055,length/2,.08,.019,length)
 for(const z of [0,length])mesh(edges,box,signal,0,.055,z,width,.019,.08)
 c.scene.add(root)
 let phase:Phase='idle',remaining=3.5,angle=0,cycles=0,monsterHits=0,playerContacts=0,skipped=0,dead=false,elapsed=0,plants=0
 const plant={x:0,z:0}
 function hide(){root.visible=false}
 hide()
 function point(dist:number,side:number){return {x:plant.x+Math.sin(angle)*dist+Math.cos(angle)*side,z:plant.z+Math.cos(angle)*dist-Math.sin(angle)*side}}
 function escape(){
  const p=c.b.p
  if(biteScore(plant,angle,width,length,p,.44)>1)return true
  const dx=p.x-plant.x,dz=p.z-plant.z,f=dx*Math.sin(angle)+dz*Math.cos(angle)
  return [-1,1].some(s=>{const end=point(f,s*(width/2+.75));return Math.hypot(end.x-p.x,end.z-p.z)<=2.5*(1.55-.22)&&c.fits(end,.48)&&c.path(p,end,.48)})
 }
 function begin(){
  const p=c.b.p,base=c.rng()*TAU,dist=length*.67
  for(let j=0;j<12;j++){const a=base+j*TAU/12,q={x:p.x-Math.sin(a)*dist,z:p.z-Math.cos(a)*dist}
   if(!c.fits(q,.65)||!c.path(q,p,.22))continue
   Object.assign(plant,q);angle=a
   if(!escape())continue
   plants=1;decoy.visible=false
   if(c.level>=750){const other=point(length*.55,width*1.6);if(c.fits(other,.65)){decoy.position.set(other.x,c.arena.height(other.x,other.z),other.z);decoy.visible=true;plants=2}}
   cycles++;elapsed=0;root.visible=true;aim.position.set(q.x,c.arena.height(q.x,q.z),q.z);return true
  }
  return false
 }
 function enter(p:Phase,t:number){phase=p;remaining=t}
 function clear(delay=4){hide();plants=0;enter('idle',delay)}
 function next(){switch(phase){
 case 'idle':if(begin())enter('grow',.5);else{skipped++;clear()}break
 case 'grow':enter('track',tracking);break
 case 'track':if(!escape()){skipped++;clear();break}c.say('捕食植物：向き固定・横へ');c.cue?.('lock',plant);enter('lock',1.55);break
 case 'lock':if(!escape()){skipped++;clear();break}enter('extend',.25);break
 case 'extend':{
   enter('bite',.10)
   const h=c.arena.height(plant.x,plant.z)
   if(biteScore(plant,angle,width,length,c.b.p,.44)<=1){playerContacts++;c.playerHit(plant,pd,'捕食植物')}
   if(c.enemyHit((p,r)=>p.y<h-1-r||p.y>h+2.1+r?Infinity:biteScore(plant,angle,width,length,p,r),md,'捕食植物')>0)monsterHits++
   break}
 case 'bite':enter('retreat',2);break
 case 'retreat':hide();plants=0;enter('idle',Math.max(0,interval-elapsed));break
 }}
 function ease(v:number){v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)}
 function draw(){
 if(phase==='idle')return
 aim.rotation.y=angle;dots.visible=phase==='track';edges.visible=phase==='lock'||phase==='extend'||phase==='bite'
 const g=phase==='grow'?ease(1-remaining/.5):phase==='retreat'?ease(remaining/1.12):1
 vine.scale.setScalar(.025+.975*g)
 const reel=phase==='retreat'?ease((2-remaining)/.66):0
 const thrust=phase==='extend'?ease(1-remaining/.25):phase==='bite'?1:phase==='retreat'?1-reel:0
 const tense=phase==='lock'?ease(1-remaining/1.55):phase==='extend'?1-thrust:0
 const breathe=Math.sin(elapsed*3.7),sway=(phase==='track'?.16:.055)*Math.sin(elapsed*2.9)*(1-thrust)*(1-tense)
 const tip=.34+(length-1.23-.34)*thrust-.19*tense
 const jawY=1.41+.10*breathe*(1-thrust)-.42*thrust-.24*tense
 // Seven linked sections follow a curved centerline: coil under the head,
 // unroll from base to tip, then lag behind the retracting jaws.
 prev.set(0,.13,0)
 for(let j=1;j<=7;j++){
   const u=j/7,arch=Math.sin(Math.PI*u),lag=phase==='retreat'?Math.sin(reel*Math.PI):0
   nextP.set(sway*u+arch*(.26*(1-thrust)+lag*.17),.13+(jawY-.13)*u+arch*(.38+.30*tense-.22*thrust),tip*u-arch*(.48*(1-thrust)+.25*tense))
   dir.subVectors(nextP,prev);const span=dir.length(),radius=.22-.084*u
   tmp.position.addVectors(nextP,prev).multiplyScalar(.5);tmp.quaternion.setFromUnitVectors(up,dir.normalize());tmp.scale.set(radius,span*.58+.045,radius);tmp.updateMatrix();stalk.setMatrixAt(j-1,tmp.matrix);prev.copy(nextP)
 }
 stalk.instanceMatrix.needsUpdate=true;head.position.copy(prev)
 head.rotation.z=(1-thrust)*(1-tense)*.10*breathe;head.rotation.x=-.12*tense+.12*thrust
 const gape=phase==='grow'?.13+.17*g:phase==='track'?.35+.08*breathe:phase==='lock'?.42+.46*tense:phase==='extend'?.88-.79*ease((.075-remaining)/.075):phase==='bite'?.09:phase==='retreat'?.11+.17*Math.sin(reel*Math.PI):.13
 upper.rotation.x=-gape;lower.rotation.x=.77*gape
 for(let i=0;i<8;i++){const a=i*TAU/8,flex=.11*Math.sin(elapsed*3.2+i*.7)*(1-thrust),pitch=.56*(1-g)-.13+flex+.26*tense-.14*thrust
   const x=.65*Math.sin(a),z=.65*Math.cos(a);pose(blades,i,x,.22,z,.28,.145,.87,pitch,a,0);pose(midribs,i,x,.348,z,.045,.038,.71,pitch,a,0)
 }
 blades.instanceMatrix.needsUpdate=true;midribs.instanceMatrix.needsUpdate=true
 fangs.visible=phase==='extend'||phase==='bite';fangs.scale.y=phase==='extend'?Math.max(.01,thrust):1

 }
 return {step(dt){if(dead||!Number.isFinite(dt)||dt<=0)return
 if(c.b.spaceReserved||c.b.outcome){if(phase!=='idle'){skipped++;clear()}return}
 let left=dt;while(left>1e-8){const take=Math.min(left,remaining)
 if(phase!=='idle')elapsed+=take
 if(phase==='track'){const target=Math.atan2(c.b.p.x-plant.x,c.b.p.z-plant.z),d=Math.atan2(Math.sin(target-angle),Math.cos(target-angle));angle+=Math.sign(d)*Math.min(Math.abs(d),take*1.65)}
 remaining-=take;left-=take;if(remaining<=1e-8)next()
 }draw()},cancel:clear,dispose(){if(dead)return;dead=true;clear();root.traverse(o=>{if(o instanceof InstancedMesh)o.dispose()});root.removeFromParent();for(const o of [fleshy,vein,orb,cone,box,leaf,lip,ivory,signal,bark])o.dispose()},snapshot(){return{phase,plant:{...plant},center:point(length/2,0),angle,width,length,lockSeconds:1.55,remaining,elapsed,plants,cycles,monsterHits,playerContacts,skipped,interval,tracking,playerDamage:pd,monsterDamage:md}}}
}
