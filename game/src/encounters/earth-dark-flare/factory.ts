import type { EncounterContext } from '../registry'
import { DarkFlareBattle, DarkFlareBoss, SummonedPouBattle } from '../../dark-flare/battle'
import { createDarkFlareSummons } from '../../dark-flare/config'
import { KabamagiaBattle } from '../../kabamagia/battle'
import { Group } from 'three'
import { Battle } from '../../battle'
import { greatsword } from '../../config'
import { quests } from '../../quests'
import { StarfellBattle } from '../../starfell/battle'
import { MonsterModel } from '../../monster-model'
import { VariantBattle } from '../../revotenshi/variant-battle'
import { KouenchoBattle } from '../../kouencho/battle'

export async function create({ data, field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const [models]=await Promise.all([Promise.all([data,...createDarkFlareSummons(quests.map(q=>q.monster))].map(config=>MonsterModel.load(config))),fieldReady])
  const [core,hippo,pou,wing,bird,variantBeast,beast]=models
  const args=[hunter,field,fx,greatsword] as const
  const mage=new DarkFlareBoss(core,...args)
  const mud=new KabamagiaBattle(hippo,...args,false,true)
  const escort=new SummonedPouBattle(pou,...args)
  const flying=new VariantBattle(wing,...args)
  const fire=new KouenchoBattle(bird,...args)
  const purple=new StarfellBattle(variantBeast,...args)
  const tarunru=new Battle(beast,...args)
  const effects=[mage.effects,mud.visuals.root,escort.effects,flying.warning,fire.visuals.root,purple.warning,new Group()]
  const encounter=new DarkFlareBattle(mage,[mud,escort,flying,fire,purple,tarunru],effects,...args)
  scope.add(...effects)
  return encounter
}
