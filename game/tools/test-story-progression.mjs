import assert from 'node:assert/strict'
import {createServer} from 'vite'

const game=await createServer({server:{middlewareMode:true}})
try {
  const saves=new Map()
  globalThis.localStorage={getItem:key=>saves.get(key)??null,setItem:(key,value)=>saves.set(key,value)}
  const {guildStories,guildRanks,clearGuildQuest,guildQuestAvailable,readGuildProgress,storyProgress}=await game.ssrLoadModule('/src/guild.ts')
  const {hunterUnlockHint}=await game.ssrLoadModule('/src/hunter-selection.ts')
  const [emperor,earth]=guildStories
  const emergency=earth.quests.find(q=>q.emergency)
  const {rollDarkFlareExtra}=await game.ssrLoadModule('/src/dark-flare/config.ts')
  const {darkFlareExtraQuest,darkFlareOnslaughtQuest,isRankedQuest,onslaughtUnlocked}=await game.ssrLoadModule('/src/quests.ts')
  assert.equal(Array.from({length:100},(_,i)=>rollDarkFlareExtra(()=>i/100)).filter(Boolean).length,40)
  assert.equal(rollDarkFlareExtra(()=>.39999),true)
  assert.equal(rollDarkFlareExtra(()=>.40),false)
  assert.equal(isRankedQuest(darkFlareExtraQuest),false)
  assert.equal(isRankedQuest(darkFlareOnslaughtQuest),true)
  assert.equal(onslaughtUnlocked(darkFlareOnslaughtQuest,true,false),false)
  assert.equal(onslaughtUnlocked(darkFlareOnslaughtQuest,false,true),true)
  assert.equal(earth.quests.filter(q=>q.hunt.monster.id==='earth-dark-flare').length,0)
  const normal=story=>story.quests.filter(q=>q.rank===1&&!q.emergency)
  const play=(story,quest)=>clearGuildQuest(quest,readGuildProgress(story),story)
  const locked=id=>Boolean(hunterUnlockHint(id,storyProgress()))
  assert.equal(locked('sniper'),true)
  assert.equal(locked('naganotama'),true)
  normal(earth).slice(0,3).forEach(q=>play(earth,q))
  assert.equal(guildQuestAvailable(emergency,readGuildProgress(earth),earth),false)
  assert.equal(locked('sniper'),true)
  play(earth,normal(earth)[3])
  assert.equal(locked('sniper'),false)
  assert.equal(locked('naganotama'),true)
  assert.equal(readGuildProgress(earth).rank,1)
  assert.equal(play(earth,emergency).rank,2)
  assert.equal(play(earth,emergency).rank,2)
  assert.equal(readGuildProgress(emperor).rank,1)
  normal(emperor).slice(0,2).forEach(q=>play(emperor,q))
  assert.equal(locked('naganotama'),false)
  assert.equal(readGuildProgress(emperor).rank,1)
  saves.set('megane-hunt-guild-v1:earth-invasion',JSON.stringify({rank:1,cleared:[emergency.id]}))
  assert.equal(readGuildProgress(earth).rank,2)
  assert.equal(locked('sniper'),false)
  assert.deepEqual(guildRanks(earth),[1,2])
  const nextEmergency={...emergency,id:'earth_future_emergency',rank:2}
  const next={...earth,quests:[...earth.quests,nextEmergency]}
  assert.deepEqual(guildRanks(next),[1,2,3])
  assert.equal(play(next,nextEmergency).rank,3)
  console.log('Story gates, independent character unlocks, first-clear promotion, migrated saves and future ranks verified.')
} finally {await game.close()}
