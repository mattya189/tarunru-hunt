import {curve,effect} from '../effect'
export const rain=effect({name:'豪雨',hint:'普通の水たまりは無害。黄縁が落雷予告、青白い電撃が感電中。床の外へ出る。',symbol:'◈',unlock:40,danger:3,cost:2,color:0x4bbefa,first:3,warning:1.5},
  l=>({interval:curve(l,15,14,12,10),duration:4,radius:curve(l,2.5,2.9,3.5,4),count:Math.round(curve(l,3,3,4,5)),damage:5,spacing:1}))
