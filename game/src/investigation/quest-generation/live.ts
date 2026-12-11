import { implemented } from '../specific/encounter'
import { investigationProfiles, levelScales } from '../balance'
import { createCommonRegistry } from '../common-anomalies/registry'
import { SPECIFIC_ANOMALIES } from '../data/anomalies/monster-specific'
import { createGenerator } from './generator'
import type { Balance } from './timing'

// The balance profiles cover the solo actors spawned by the investigation battle loader.
const balance: Balance = {
  version:'solo-profiles-1',
  estimate({team,field,difficultyLevel}) {
    let seconds=0
    for(const target of team) {
      const profile=investigationProfiles[target.battleId]
      if(!profile)return null
      seconds+=profile.targetSeconds
    }
    const crowding=(team.length-1)*0.025*24/field.radius
    return seconds*levelScales(difficultyLevel).hp*(1+crowding)
  },
}

export const previousLiveGenerator=createGenerator({balance,registry:createCommonRegistry({external:SPECIFIC_ANOMALIES}).questRegistry()})

export const playableRegistry=createCommonRegistry({version:'specific-stage7a-v1',external:SPECIFIC_ANOMALIES.map(a => implemented.has(a.id+'@'+a.revision) ? {...a,singleTargetOnly:true} : a),externalImplemented:implemented})
export const liveGenerator=createGenerator({balance,registry:playableRegistry.questRegistry()})
