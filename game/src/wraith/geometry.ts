import { Vector3 } from 'three'

export function facing(from:Vector3,to:Vector3) {
  const d = to.clone().sub(from).setY(0)
  return d.lengthSq()>.0001 ? d.normalize() : d.set(0,0,1)
}

export function turn(d:Vector3,angle:number) {
  const c=Math.cos(angle), s=Math.sin(angle)
  return new Vector3(d.x*c+d.z*s,0,d.z*c-d.x*s)
}

export function distance(a:Vector3,b:Vector3) {
  return Math.hypot(a.x-b.x,a.z-b.z)
}

export function insideLane(p:Vector3,o:Vector3,d:Vector3,length:number,width:number) {
  const x=p.x-o.x,z=p.z-o.z, along=x*d.x+z*d.z
  return along>=0 && along<=length && Math.abs(x*d.z-z*d.x)<=width/2
}

export function insideSector(p:Vector3,o:Vector3,d:Vector3,radius:number,halfAngle:number) {
  const r=distance(p,o)
  return r<=radius && (r<.001 || (p.x-o.x)*d.x+(p.z-o.z)*d.z>=r*Math.cos(halfAngle))
}

export const finish = {radius:12,halfGap:.43,inner:.68}
export function insideBurst(p:Vector3,o:Vector3,safe:Vector3,radius=finish.radius) {
  return distance(p,o)>=finish.inner && distance(p,o)<=radius && !insideSector(p,o,safe,radius,finish.halfGap)
}
