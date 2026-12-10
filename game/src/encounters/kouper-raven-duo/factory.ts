import type { EncounterContext } from '../registry'
import { effectQuality } from '../../quality'
import { greatsword } from '../../config'
import { DuoBattle } from '../../duo/battle'
import { kouperDuo, ravenDuo } from '../../duo/config'
import { MonsterModel } from '../../monster-model'
import { KouperBattle } from '../../kouper/battle'
import { RavenBattle } from '../../raven/battle'

export async function create({ field, fieldReady, scope, hunter, fx, quality }: EncounterContext) {
  const [paperModel,ravenModel]=await Promise.all([MonsterModel.load(kouperDuo),MonsterModel.load(ravenDuo),fieldReady])
  const paperBoss=new KouperBattle(paperModel,hunter,field,fx,greatsword)
  const ravenBoss=new RavenBattle(ravenModel,hunter,field,fx,greatsword)
  const encounter=new DuoBattle(paperBoss,ravenBoss,hunter,field,fx,greatsword)
  encounter.setQuality(effectQuality(quality))
  encounter.attach(scope)
  return encounter
}
