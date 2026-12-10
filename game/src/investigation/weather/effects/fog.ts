import {curve,effect} from '../effect'
export const fog=effect({name:'濃霧',hint:'遠景が戦闘中ずっと霞む。照準はそのまま。大技の予告が近づくと霧が少し薄くなる。',symbol:'≋',unlock:20,danger:2,cost:2,color:0xcadce1,first:0,warning:0},
  l=>({visibility:curve(l,18,15,12,10)}))
