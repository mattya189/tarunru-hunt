import {curve,effect} from '../effect'
export const frost=effect({name:'極寒',hint:'結晶が浮かぶ氷床だけ滑る。乾いた通路なら足が流れず攻撃できる。',symbol:'❄',unlock:20,danger:2,cost:2,color:0x9deaff,first:7,warning:2},
  l=>({interval:curve(l,22,25,28,32),duration:curve(l,15,18,22,25),radius:curve(l,2.5,2.9,3.4,4),count:Math.round(curve(l,3,3,4,5)),force:curve(l,.36,.41,.48,.55)}))
