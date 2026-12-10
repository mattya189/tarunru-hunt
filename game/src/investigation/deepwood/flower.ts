import {Group,Mesh,MeshBasicMaterial,ConeGeometry,BoxGeometry,SphereGeometry,RingGeometry,Vector3,DoubleSide,BufferGeometry,Float32BufferAttribute,InstancedMesh,Object3D} from 'three'
import type {WoodContext,WoodEffect,Point} from './types'
import {lerpKnots} from './types'

/** Release order never depends on a later player position. Geometry dimensions are full widths. */
export function flowerStats(level:number,unlock:number){
 const k=(v:number[])=>lerpKnots(level,unlock,v)
 return {interval:k([24,23,22,21]),count:level>=1000?4:level>=500?3:2,width:k([3.2,3.8,4.4,5]),length:k([7,8.5,10,11]),warning:k([3,3,3,3.2]),spacing:k([.9,.85,.8,.8]),damage:Math.round(k([12,14,16,18]))}
}
export function createFlower(c:WoodContext):WoodEffect{
 const s=flowerStats(c.level,c.unlock),group=new Group();group.name='毒花開花';c.scene.add(group)
 const box=new BoxGeometry(1,1,1),petal=new SphereGeometry(1,8,5),cone=new ConeGeometry(1,1,3),ring=new RingGeometry(.68,.75,20)
 // Sculpt a tapered petal, arched around its central rib rather than using spherical petals.
 const blade=new BufferGeometry(),verts:number[]=[],indices:number[]=[]
 for(let row=0;row<=7;row++){const v=row/7,w=.018+.23*Math.sin(Math.PI*v)**.8
  for(let col=-1;col<=1;col++){verts.push(col*w,v*.78,.22*v*v+.065*(1-Math.abs(col))*Math.sin(Math.PI*v))
   if(row&&col>-1){const j=row*3+col+1;indices.push(j-4,j-3,j,j-4,j,j-1)}}
 }
 blade.setAttribute('position',new Float32BufferAttribute(verts,3));blade.setIndex(indices);blade.computeVertexNormals()
 const pose=new Object3D()
 const ease=(v:number)=>{v=Math.min(1,Math.max(0,v));return v*v*(3-2*v)}
 const mat=(color:number,opacity=1)=>new MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:false,side:DoubleSide})
 const materials=[mat(0x387755),mat(0xe990b5),mat(0xffdf86),mat(0xffc875,.88),mat(0xcabb67,.35),mat(0xfaffba),mat(0xb54a83),mat(0x66ae69)]
 const mesh=(parent:Group,geo:typeof box|typeof petal|typeof cone|typeof ring,i:number)=>{const m=new Mesh(geo,materials[i]);parent.add(m);return m}
 const burst=new Group();group.add(burst);burst.visible=false
 const chips=Array.from({length:5},(_,j)=>{const m=mesh(burst,petal,1);m.scale.set(.085,.14,.06);m.rotation.z=j;return m})
 let burstAt=-Infinity,retries=0,deferrals=0,skipped=0
 const slots=Array.from({length:4},(_,i)=>{
  const g=new Group(),plant=new Group(),marks=new Group();group.add(g);g.add(plant,marks)
  const stem=mesh(plant,box,0);stem.scale.set(.12,.6,.12);stem.position.y=.3
  const crown=new Group();plant.add(crown);crown.position.y=.60
  const batch=(size:number,col:number,owner:Group)=>{const m=new InstancedMesh(blade,materials[col],size);m.frustumCulled=false;owner.add(m);return m}
  const outer=batch(8,6,crown),inner=batch(6,1,crown),leaves=batch(4,7,plant)
  const heart=mesh(crown,petal,2);heart.position.y=.15;heart.scale.set(.16,.22,.16)
  const outline=mesh(marks,ring,3);outline.rotation.x=-Math.PI/2;outline.position.y=.045
  for(const side of [-1,1]){const edge=mesh(marks,box,3);edge.position.set(side*s.width/2,.055,s.length/2);edge.scale.set(.055,.025,s.length)}
  for(let j=0;j<=i;j++){const tick=mesh(marks,box,5);tick.scale.set(.22,.03,.065);tick.position.set((j-i/2)*.32,.06,.8)}
  for(let j=1;j<=2;j++){const arrow=mesh(marks,cone,2);arrow.rotation.x=Math.PI/2;arrow.scale.set(.32,.55,.16);arrow.position.set(0,.09,s.length*j/3)}
  const motes=Array.from({length:6},()=>mesh(g,petal,2));const wave=mesh(g,box,4),rim=mesh(g,box,5);rim.scale.set(s.width,.11,.09)
  g.visible=false
  return {g,plant,outer,inner,leaves,crown,heart,motes,wave,rim,id:i,x:0,z:0,dx:0,dz:0,release:0,pruned:false,hit:false,front:0,tail:0}
 })
 let now=0,start=0,next=3,cycle=0,n=0,pruned:number|null=null,escape:Point|null=null,lastHit=-Infinity
 const scratch=new Vector3(),speed=s.length/1.3,dwell=.8
 const clear=()=>{n=0;pruned=null;escape=null;for(const b of slots)b.g.visible=false}
 // Keep the first bud readable and reachable, but do not grow at the player’s feet.
 const budSetback=2.65, retreatDistance=4.20, localRadius=10.5
 const plan=()=>{
  const p=c.b.p,seed=c.rng()*2*Math.PI;clear()
  for(let attempt=0;attempt<16;attempt++){
   const a=seed+attempt*Math.PI/8,dx=Math.cos(a),dz=Math.sin(a),sx=-dz,sz=dx
   const e={x:p.x-dx*retreatDistance,z:p.z-dz*retreatDistance}
   if(!c.fits(e,.85)||!c.path(p,e,.85))continue
   const proposed:(Point & {dx:number;dz:number})[]=[]
   for(let i=0;i<s.count;i++){
    // Keep origins side-by-side so their directions can be read from one position.
    const off=[0,1,-1,2][i]*Math.min(4.95,s.width+.9),q={x:p.x-budSetback*dx+sx*off,z:p.z-budSetback*dz+sz*off}
    if(Math.hypot(q.x-p.x,q.z-p.z)>localRadius)continue
    // A late flower cuts across the obvious side-step, never the retreat behind the origins.
    const degrees=c.level<500?0:c.level<750?16:c.level<1000?24:32
    const turn=[0,-1,-1.35,.85][i]*degrees*Math.PI/180, vx=dx*Math.cos(turn)+sx*Math.sin(turn),vz=dz*Math.cos(turn)+sz*Math.sin(turn)
    const end={x:q.x+s.length*vx,z:q.z+s.length*vz}
    // Even with a player-radius margin the retreat endpoint is outside every swept rectangle.
    const ex=e.x-q.x,ez=e.z-q.z,along=ex*vx+ez*vz,across=Math.abs(-ex*vz+ez*vx)
    if(along>=-.85&&along<=s.length+.85&&across<=s.width/2+.85)continue
    if(!c.fits(q,s.width/2)||!c.fits(end,s.width/2)||!c.path(q,end,s.width/2)||!c.path(p,q,.45))continue
    proposed.push({...q,dx:vx,dz:vz})
   }
   if(!proposed.length||Math.hypot(proposed[0].x-p.x,proposed[0].z-p.z)>budSetback+.10)continue
   const cap=Math.floor(Math.PI*c.arena.radius**2*.35/(s.width*s.length))
   n=Math.min(cap,proposed.length);if(!n)continue
   retries=0;start=now;cycle++;escape=e;next=start+s.interval
   for(let i=0;i<n;i++){
    const b=slots[i],q=proposed[i];Object.assign(b,q,{release:start+s.warning+i*s.spacing,pruned:false,hit:false,front:0,tail:0})
    b.g.position.set(q.x,c.arena.height(q.x,q.z)+.02,q.z);b.g.rotation.y=Math.atan2(q.dx,q.dz);b.g.visible=true
   }
   c.say('毒花開花：花芽を一つ刈るか、帯の外へ');return
  }
  if(retries<2){retries++;deferrals++;next=now+2}else{skipped++;retries=0;next=now+s.interval}
 }
 const prune=(id:number)=>{if(id<0||pruned!==null)return false;const b=slots[id];pruned=id;b.pruned=true;b.g.visible=false;burst.position.copy(b.g.position);burstAt=now;burst.visible=true;c.say('花芽を切断：この帯は安全');return true}
 const candidates=()=>slots.slice(0,n).filter(b=>!b.pruned&&now<b.release)
 return {
  step(dt){if(!(dt>0))return;const prev=now;now+=dt;if(!n&&now>=next)plan()
   const f=(now-burstAt)/.38;burst.visible=f>=0&&f<1
   if(burst.visible)chips.forEach((chip,i)=>{const a=i*Math.PI*2/chips.length;chip.position.set(Math.cos(a)*f*.65,.65+.32*Math.sin(f*Math.PI)-f*.39,Math.sin(a)*f*.65);chip.scale.set(.085*(1-f),.14*(1-f),.06*(1-f))})
   for(let i=0;i<n;i++){const b=slots[i];if(b.pruned)continue
    const t=now-b.release,age=now-start,sprout=ease(age/.55),anticipate=ease((t+.9)/.9),wilt=ease((t-1.55)/.72)
    b.plant.scale.set(.18+.82*sprout,.035+.965*sprout,.18+.82*sprout)
    const breath=Math.sin(age*3.2+b.id*.8),gust=Math.sin(age*5+b.id)
    b.crown.rotation.set(.045*breath-.14*anticipate+.23*Math.sin(Math.max(0,t)*13)*Math.exp(-Math.max(0,t)*4)*anticipate,.12*breath,.075*gust)
    b.heart.scale.set(.13+.10*anticipate,.18+.10*anticipate-.1*wilt,.13+.10*anticipate)
    for(let layer=0;layer<3;layer++){const petals=layer===0?b.outer:layer===1?b.inner:b.leaves
     for(let j=0;j<petals.count;j++){
      const a=j*Math.PI*2/petals.count+layer*.45,delay=.08*(.5+.5*Math.cos(a)),opening=ease((t+.48-delay-layer*.075)/.48)
      const angle=layer===2?.64+1.03*sprout+.075*breath:(layer===0?.22:.13)+opening*(layer===0?1.54:1.13)+wilt*.46+.045*gust+.065*anticipate*Math.sin(a+age*5)
      pose.position.set(Math.sin(a)*(layer===2?.055:.095),layer===2?.23+j*.052:layer*.05,Math.cos(a)*(layer===2?.055:.095))
      pose.rotation.set(angle,a+Math.sin(age*2+a)*.035,0,'YXZ');const h=layer===0?1.12:layer===1?.81:.61
      pose.scale.set(h*(1+.10*breath),h,h);pose.updateMatrix();petals.setMatrixAt(j,pose.matrix)
     }
     petals.instanceMatrix.needsUpdate=true
    }
    b.front=Math.min(s.length,Math.max(0,t*speed));b.tail=Math.min(s.length,Math.max(0,(t-dwell)*speed))
    const active=t>=0&&b.front>b.tail;b.wave.visible=b.rim.visible=active
    if(active){b.wave.position.set(0,.15,(b.front+b.tail)/2);b.wave.scale.set(s.width,.24,b.front-b.tail);b.rim.position.set(0,.22,b.front)}
    for(let j=0;j<b.motes.length;j++){const m=b.motes[j];m.visible=active&&(!c.low||j%2===0);if(m.visible){const phase=(t*1.2+j*.618)%1;m.scale.setScalar(.055+.04*Math.sin(phase*Math.PI));m.position.set(s.width*((j+.5)/6-.5)+.10*Math.sin(t*8+j),.14+.58*Math.sin(phase*Math.PI)**2,b.tail+(b.front-b.tail)*phase)}}
    // Fold the spent corolla and its projected lane back into the floor for 0.8s.
    const remain=Math.max(0,Math.min(1,(1.3+dwell+.8-t)/.8));b.g.scale.set(remain,remain,remain)
    b.g.visible=t<1.3+dwell+.8
    if(t>=0&&!b.hit&&now-lastHit>=.9){
     const x=c.b.p.x-b.x,z=c.b.p.z-b.z,d=x*b.dx+z*b.dz,w=Math.abs(-x*b.dz+z*b.dx)
     if(d>=0&&d<=s.length&&w<=s.width/2&&now>=b.release+d/speed&&prev<b.release+d/speed+dwell){
      b.hit=true;lastHit=now;c.playerHit(b,s.damage,'毒花開花')
     }
    }
   }
   if(n&&now>=slots[n-1].release+1.3+dwell+.8)clear()
  },
  strike(damage,volume){if(pruned!==null||damage<=0)return 0;let id=-1,nearest=Infinity
   for(const b of candidates()){scratch.set(b.x,c.arena.height(b.x,b.z)+.72,b.z);const v=volume(scratch,.65),d=c.b.p.distanceToSquared(scratch);if(Number.isFinite(v)&&v<=1&&d<nearest){nearest=d;id=b.id}}
   return prune(id)?1:0},
  shoot(from,to,damage){if(pruned!==null||damage<=0)return false;const x=to.x-from.x,y=to.y-from.y,z=to.z-from.z,l=x*x+y*y+z*z;if(l<1e-9)return false;let id=-1,best=Infinity
   for(const b of candidates()){const u=b.x-from.x,v=c.arena.height(b.x,b.z)+.72-from.y,w=b.z-from.z,t=(u*x+v*y+w*z)/l,rad=.65**2-(u*u+v*v+w*w-t*t*l);if(rad<0)continue;const delta=Math.sqrt(rad/l),entry=Math.max(0,t-delta);if(t+delta>=0&&entry<=1&&entry<best){id=b.id;best=entry}}
   return prune(id)},
  cancel(){clear();burst.visible=false;burstAt=-Infinity;retries=0;next=now+Math.min(5,s.interval);lastHit=-Infinity},
  dispose(){clear();group.removeFromParent();for(const b of slots){b.outer.dispose();b.inner.dispose();b.leaves.dispose()}[box,petal,cone,ring,blade,...materials].forEach(x=>x.dispose())},
  snapshot(){return {phase:!n?'idle':now<start+s.warning?'warning':'pollen',cycle,deferrals,skipped,placementSkipped:skipped,time:now,pruned,escape,damage:s.damage,interval:s.interval,warning:s.warning,buds:slots.slice(0,n).map(b=>({id:b.id,x:b.x,z:b.z,dx:b.dx,dz:b.dz,width:s.width,length:s.length,releaseIn:b.release-now,pruned:b.pruned,hit:b.hit,front:b.front,tail:b.tail}))}}
 }
}
