import type {Ability} from '../../abilities'

export default [{
  id:'pulse',name:'試験波',damage:35,cooldown:4,windup:.3,active:.1,recovery:.5,
  hit(battle,move){
    battle.strikeAbility((point,radius)=>point.distanceToSquared(battle.p)/(2+radius)**2,move.damage,move.name,true)
  },
}] satisfies Ability[]
