import {curve,effect} from '../effect'
export const thunder=effect({name:'雷嵐',hint:'黄と白の輪から出る。落雷はガード・ジャストガード・回避で防げる。',symbol:'ϟ',unlock:20,danger:3,cost:2,color:0x9cbcff,first:7,warning:1.2},
  l=>({interval:curve(l,12,11,9,8),duration:.7,radius:curve(l,2,2.4,3,3.5),count:Math.round(curve(l,1,2,2,3)),damage:Math.round(curve(l,15,17,21,25))}))
