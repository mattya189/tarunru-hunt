import type { SoundCue } from '../battle-audio'
import { tidebeast, type MonsterData, type Motion } from '../config'
import { darkFlare } from '../dark-flare/config'
import { emperor } from '../emperor/config'
import { ganmel } from '../ganmel/config'
import { darkFlareWon } from '../hunter-skins'
import { kabamagia } from '../kabamagia/config'
import { kogobon } from '../kogobon/config'
import { kogobonEmperor } from '../kogobon/emperor-config'
import { kouencho, mr4Enen } from '../kouencho/config'
import { kouper } from '../kouper/config'
import { manbunwaldo } from '../manbunwaldo/config'
import { mr4RavenEmperor } from '../raven/config'
import { revotenshi, variant, veteran } from '../revotenshi/config'
import { sabottenanbon, sabottenanbonOvergrowth } from '../sabottenanbon/config'
import { shikouki } from '../shikouki/config'
import { wanda } from '../wanda/config'

type Staging = 'stride' | 'descent' | 'emerge' | 'uncoil'
type Profile = {
  staging:Staging; accent:number; motion:Motion; cue:SoundCue
  voice?:SoundCue; direction?:-1|1; lift?:number; tempo?:number
}
export type MonsterGalleryEntry = {
  id:string; title:string; icon:string; monster:MonsterData
  profile?:Profile; hiddenUntilDarkFlare?:true
}

function entry(monster:MonsterData,icon:string,profile?:Profile,hiddenUntilDarkFlare?:true):MonsterGalleryEntry {
  return {id:'intro-'+monster.id,title:monster.name,icon,monster,profile,hiddenUntilDarkFlare}
}

// One film per distinct monster or named form. Quest aliases and multi-target
// encounters are not monsters and do not get duplicate cards.
export const monsterGallery:readonly MonsterGalleryEntry[]=[
  entry(sabottenanbon,'sabottenanbon'),
  entry(kogobon,'kogobon'),
  entry(kouencho,'kouencho'),
  entry(ganmel,'ganmel'),
  entry(tidebeast,'tarunru',{staging:'stride',accent:0x7bcad8,motion:'roar',cue:'shockwave'}),
  entry(kabamagia,'kabamagia',{staging:'emerge',accent:0xb6854f,motion:'idle',cue:'mud-splash',voice:'mud-roar',direction:-1}),
  entry(revotenshi,'revotenshi',{staging:'descent',accent:0x74e8da,motion:'roar',cue:'air-pressure',voice:'revotenshi-voice-intro',lift:1.2}),
  entry(variant,'revotenshi-variant',{staging:'descent',accent:0xe39756,motion:'sweepLeftHit',cue:'wing-dive',direction:-1,lift:.8,tempo:.83}),
  entry(sabottenanbonOvergrowth,'sabottenanbon',{staging:'emerge',accent:0xa4d758,motion:'enrage',cue:'thorn-volley',voice:'sabottenanbon-voice-3'}),
  entry(shikouki,'shikouki',{staging:'emerge',accent:0xc67dff,motion:'summon',cue:'crystal-burst',direction:-1}),
  entry(kouper,'kouper-toiper',{staging:'uncoil',accent:0xffe0ad,motion:'paperSpin',cue:'paper-spin',voice:'kouper-voice-intro'}),
  entry(manbunwaldo,'manbunwaldo',{staging:'descent',accent:0xa0d9ff,motion:'idle',cue:'wyvern-freeze',voice:'wyvern-roar',direction:-1,lift:.8}),
  entry(wanda,'wanda-butterfly-king',{staging:'descent',accent:0xc994ed,motion:'wandaCross',cue:'wanda-slash',lift:4.8}),
  entry(kogobonEmperor,'kogobon',{staging:'stride',accent:0xf3a65b,motion:'ultimateCharge',cue:'emperor-impact',voice:'kogobon-voice-3',direction:-1}),
  entry(emperor,'tarunru',{staging:'stride',accent:0xfa9558,motion:'roar',cue:'emperor-impact',voice:'tarunru-voice-emperor-rage',direction:-1,tempo:.88}),
  entry(veteran,'revotenshi',{staging:'stride',accent:0xf39b73,motion:'sweepRightHit',cue:'air-pressure',voice:'revotenshi-voice-intro',direction:-1}),
  entry(mr4Enen,'kouencho',{staging:'descent',accent:0xff571c,motion:'fireBreath',cue:'fire-wave',voice:'kouencho-voice-intro',lift:1.6}),
  entry(mr4RavenEmperor,'terracular-raven',{staging:'stride',accent:0xf668a8,motion:'special',cue:'beam-release',voice:'raven-emperor-voice-intro',tempo:.8}),
  entry(darkFlare,'dark-flare',{staging:'emerge',accent:0xc889f8,motion:'special',cue:'flare-3',direction:-1},true),
]

export const publicMonsterGallery=()=>monsterGallery.filter(movie=>!movie.hiddenUntilDarkFlare||darkFlareWon())
