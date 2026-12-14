import { guildStories, guildQuestAvailable, readGuildProgress } from '../guild'
import { quests, veteranQuest } from '../quests'
import { sequentialMembers } from '../sequential-hunts'
import { tidebeast, type MonsterData } from '../config'
import { extraQuestWon } from '../revotenshi/extra-quest'
import type { HunterId } from '../rankings'

export const scaling=[
  {hp:1.9,damage:1,poise:1.5,resist:1.3,tempo:1.05},
  {hp:2.7,damage:1.05,poise:2,resist:1.6,tempo:1.1},
  {hp:3.5,damage:1.1,poise:2.5,resist:1.9,tempo:1.15},
]
export type Profile={hunter:HunterId,name:string,skin?:string}
export type Mode='random'|'raid'
export type Raid={
  template:MonsterData,test:boolean, phases:number[],interval:number, enrageAt:number,
  cores:(players:number)=>number, breakDamage:number, burst:number,
  assets?:{animation?:string,voice?:string,effect?:string}
}
export const raids=new Map<string,Raid>([
  ['prism-test',{template:{...tidebeast,id:'prism-test',name:'共鳴獣・双環（試験個体）',hp:1050},
    test:true,phases:[.7,.35],interval:12,enrageAt:75,cores:n=>n,breakDamage:85,burst:32}]
])
export function catalog(mode:Mode,grade:string,all=false){
  const pool=new Map<string,MonsterData>()
  if(mode==='raid'){
    for(const [id,raid] of raids)pool.set(id,raid.template)
    return pool
  }
  const linked=new Set<string>()
  const add=(q:typeof quests[number])=>{
    if(q.monster.virus)return // Requires per-seat infection and synchronized suppression.
    if((grade==='all'||grade===String(q.difficulty))&&!sequentialMembers(q.monster)&&!q.companionIcon)
      pool.set(q.monster.id,q.monster)
  }
  for(const story of guildStories){
    const progress=readGuildProgress(story)
    for(const quest of story.quests){
      linked.add(quest.hunt.monster.id)
      if(all||guildQuestAvailable(quest,progress,story))add(quest.hunt)
    }
  }
  for(const q of quests)if(!q.event&&!q.extraOnly&&!linked.has(q.monster.id))add(q)
  if(all||extraQuestWon())add(veteranQuest)
  return pool
}
export function scaled(m:MonsterData,n:number):MonsterData{
  const s=scaling[n-2]
  if(!s)throw Error('参加人数が範囲外')
  return {...m,hp:Math.round(m.hp*s.hp),soloPaceHpBefore:m.soloPaceHpBefore??m.hp,
    ai:{...m.ai,stagger:m.ai.stagger*s.poise,topple:m.ai.topple*s.poise}}
}
