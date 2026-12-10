export interface Segment {ax:number;az:number;bx:number;bz:number;dx:number;dz:number;length:number}
export function segment(ax:number,az:number,bx:number,bz:number):Segment {
  const length=Math.hypot(bx-ax,bz-az)
  return {ax,az,bx,bz,length,dx:(bx-ax)/length,dz:(bz-az)/length}
}
export function lateral(s:Segment,x:number,z:number){return (x-s.ax)*s.dz-(z-s.az)*s.dx}
export function along(s:Segment,x:number,z:number){return (x-s.ax)*s.dx+(z-s.az)*s.dz}
export function contains(s:Segment,x:number,z:number,half:number){
  const position=along(s,x,z)
  return position>=0&&position<=s.length&&Math.abs(lateral(s,x,z))<=half
}
export function distanceSquared(ax:number,az:number,bx:number,bz:number){return (ax-bx)**2+(az-bz)**2}
