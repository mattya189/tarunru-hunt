import {curve,effect} from '../effect'
export const heat=effect({name:'熱波',hint:'橙の縞の内側だけダメージ。ガードでは防げない。乾いた側面から攻める。',symbol:'♨',unlock:40,danger:3,cost:2,color:0xff8d3d,first:7,warning:2},
  l=>({interval:19,duration:10,radius:curve(l,3,3.5,4.1,5),count:Math.round(curve(l,2,2,3,4)),damage:Math.round(curve(l,3,3,4,5)),spacing:1}))
