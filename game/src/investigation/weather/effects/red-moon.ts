import {curve,effect} from '../effect'
export const redMoon=effect({name:'赤月',hint:'赤い月の間、すべての対象の通常攻撃が強くなる。月が沈むまで攻め急がない。',symbol:'☾',unlock:20,danger:2,cost:2,color:0xff462a,first:6,warning:2},
  l=>({interval:20,duration:5,force:curve(l,.10,.13,.17,.20)}))
