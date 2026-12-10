/** New IDs: the original 20 catalog records contain none of these six exact mechanics. */
export const spaceKinds=['invasion','rift','reversal','sanctuary','miasma','collapse'] as const
export type SpaceKind=typeof spaceKinds[number]
export const spaceId=(k:SpaceKind)=>'field-space-'+k
export const spaceKind=(id:string)=>spaceKinds.find(k=>spaceId(k)===id)
export const spaceDefinitions={
  invasion:{name:'異界侵食',hint:'紫の亀裂を避けて攻め、空が戻ったら反撃。',unlock:20,danger:4,cost:3,symbol:'◈'},
  rift:{name:'時空断裂',hint:'亀裂の向きと足元の発射線を読み、間へ移動。',unlock:30,danger:4,cost:3,symbol:'⌁'},
  reversal:{name:'光闇反転',hint:'足元の模様と次の境界を見て、反転前に移動。',unlock:30,danger:4,cost:3,symbol:'◩'},
  sanctuary:{name:'聖域',hint:'浄化波が来たら動く白金の輪の中へ。',unlock:20,danger:3,cost:2,symbol:'◎'},
  miasma:{name:'怪物瘴気',hint:'瘴気を避け、蓄積したら青白い浄化領域へ。',unlock:20,danger:3,cost:2,symbol:'♧'},
  collapse:{name:'世界崩壊',hint:'崩壊は4段階。終焉波動は白金の輪へ避難。',unlock:90,danger:5,cost:4,symbol:'✴'},
} as const
export interface SpaceMarker {
 type:'hazard'|'safe'|'cleanse'|'rift'|'beam'|'tile'|'wave'|'crack'
 x:number;z:number;r:number;angle?:number;length?:number;width?:number;active:boolean;next?:boolean;shape?:'rect'|'sector';arc?:number
}
export interface SpaceFrame {
 kind:SpaceKind;time:number;phase:number;alien:number;stage:'idle'|'warning'|'active'|'transition';progress:number;markers:readonly SpaceMarker[]
}
export function spaceStats(kind:SpaceKind,level:number) {
 const start=spaceDefinitions[kind].unlock,l=Math.min(1000,Math.max(start,level))
 const knots=[start,100,500,1000]
 const v=(a:number,b:number,c:number,d:number)=>{
   const vals=[a,b,c,d],i=l<=100?0:l<=500?1:2
   return vals[i]+(vals[i+1]-vals[i])*(l-knots[i])/(knots[i+1]-knots[i])
 }
 const n=(...x:[number,number,number,number])=>Math.round(v(...x))
 return {level:l,invasionTime:v(8,10,12,15),normalTime:v(22,19,15,11),speed:v(.05,.08,.12,.15),attack:v(.1,.11,.13,.15),
   count:n(1,2,3,4),riftWidth:v(1.5,1.7,2,2.5),riftDamage:n(24,28,35,42),riftInterval:v(18,16,14,12),riftWarning:v(2,2,1.8,1.5),
   flipInterval:v(14,12,10,8),cells:n(4,4,8,12),dot:n(3,3,4,5),safeCount:n(1,2,2,3),safeRadius:v(6,5.7,5,4),
   safeSpeed:v(.6,.9,1.2,1.5),waveInterval:v(18,16,14,12),waveDamage:n(25,28,34,40),pools:n(2,3,4,5),poolRadius:v(3,3.5,4.25,5),
   buildup:v(8,10,13,16),natural:v(12,11,9,8),burst:n(20,23,29,35),endDamage:n(40,40,52,65),endInterval:v(18,18,16,14)}
}
