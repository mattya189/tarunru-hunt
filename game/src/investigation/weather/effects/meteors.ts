import {curve,effect} from '../effect'
export const meteors=effect({name:'隕石雨',hint:'番号順に着弾。ガード不可。円の外へ出るか、直前に回避する。',symbol:'✦',unlock:60,danger:4,cost:3,color:0xff5b2f,first:7,warning:2.25},
  l=>({interval:curve(l,20,19,17,15),duration:.8,radius:curve(l,3,3.5,4.2,5),count:Math.round(curve(l,2,2,3,4)),damage:Math.round(curve(l,25,28,34,40)),spacing:curve(l,1,.93,.78,.65)}))
