import type { Arena } from './world'

/** Ground clearance for a regular combat telegraph and its walking exit. */
export function circularGroundFits(arena:Arena,x:number,z:number,r:number):boolean {
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(r)||r<0)return false
  const radius=Math.max(.05,r)
  if(arena.edgeDistance(x,z)<radius+.35||arena.blocksGround(x,z,radius))return false
  const h=arena.height(x,z)
  if(!Number.isFinite(h))return false
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4
    const y=arena.height(x+radius*Math.cos(angle),z+radius*Math.sin(angle))
    if(!Number.isFinite(y)||Math.abs(y-h)>radius*.65+.15)return false
  }
  return true
}
