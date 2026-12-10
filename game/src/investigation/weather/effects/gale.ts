import {curve,effect} from '../effect'
export const gale=effect({name:'暴風',hint:'矢印へ一定の風が吹く。逆方向に歩ける。ガード・回避・溜め中は流されない。',symbol:'➔',unlock:40,danger:3,cost:2,color:0xb5ffdb,first:6,warning:2},
  l=>({interval:15,duration:3,force:curve(l,1,1.2,1.5,1.8)}))
