// HUNT_PLAYWRIGHT=... HUNT_CHROMIUM=... node tools/test-monster-audio-roster.mjs
import assert from 'node:assert/strict'
import {readdir,readFile} from 'node:fs/promises'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error',plugins:[{
  name:'audio-roster-fixture',enforce:'pre',
  transform(code,id){
    if(id.endsWith('/src/battle-audio.ts')) return code+'\nexport {cues,clipFilename};'
    if(!id.endsWith('/src/main.ts')) return
    const marker="    if(testMode) Object.assign(window,{huntTestStart:"
    assert.ok(code.includes(marker))
    return code.replace(marker,`    if(testMode) Object.assign(window,{audioRoster:{
      ready:()=>audio,
      plans:()=>[...new Map([darkFlare,...[...quests,...onslaughtQuests,...guildStories.flatMap(s=>s.quests.map(q=>q.hunt))]
        .flatMap(q=>sequentialMembers(q.monster)??[q.monster])].map(m=>[m.id,questAudioCues(m,'greatsword')])).entries()],
    }})
`+marker)
  }
}]})
await server.listen()
let browser
try {
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  const base=server.resolvedUrls.local[0]
  await page.goto(base+'?test&opponent=emperor-mr4-makua')
  await page.waitForFunction(()=>!!window.audioRoster)
  const result=await page.evaluate(async()=>{
    const {cues,clipFilename,BattleAudio,fullMonsterVoices}=await import('/src/battle-audio.ts')
    const plans=Object.fromEntries(audioRoster.plans())
    const files=Object.keys(cues).map(clipFilename)
    const context=new AudioContext()
    const lengths=[]
    for(let i=0;i<files.length;i+=12) {
      lengths.push(...await Promise.all(files.slice(i,i+12).map(async file=>{
        const response=await fetch('/audio/sfx/'+file)
        if(!response.ok)throw Error(file+' '+response.status)
        const decoded=await context.decodeAudioData(await response.arrayBuffer())
        return decoded.length
      })))
    }
    await context.close()
    // Unlisted runtime voices must fetch the exact recording and play once.
    const audio=new BattleAudio()
    audio.unlock()
    await audio.context.resume()
    audio.limitQuestVoices([])
    const runtime='tarunru-voice-rush'
    const realFetch=window.fetch.bind(window)
    let attempts=0
    window.fetch=(url,...args)=>String(url).endsWith(runtime+'.mp3')&&++attempts===1
      ? Promise.reject(new Error('simulated transient failure')) : realFetch(url,...args)
    audio.play(runtime)
    const timeout=performance.now()+1000
    while(!audio.isPlaying(runtime)&&performance.now()<timeout)await new Promise(r=>setTimeout(r,10))
    window.fetch=realFetch
    const voice=[...audio.voices].find(v=>v.cue===runtime)
    const exact=!!voice&&voice.source.buffer===audio.buffers.get(runtime)&&voice.source.playbackRate.value===1
    audio.stopEffects()
    await audio.context.close()
    return {plans,files,lengths,exact,attempts,fullMonsterVoices}
  })
  const files=await readdir('public/audio/sfx')
  assert.deepEqual(result.files.sort(),files.sort())
  assert.ok(result.lengths.every(n=>n>0))
  for(const file of files)
    assert.deepEqual(await readFile('public/audio/sfx/'+file),await readFile('../audio/sfx/'+file),file)
  for(const id of ['tarunru-variant','earth-tarunru-variant','earth-dark-flare','dark-flare-onslaught']){
    assert.ok(result.plans[id]?.includes('tarunru-voice-rush'),id)
    assert.ok(result.plans[id]?.includes('tarunru-voice-spin'),id)
  }
  for(const id of ['earth-dark-flare','dark-flare-onslaught'])
    assert.ok(result.plans[id].includes('kouencho-voice-shot'),id)
  for(const required of ['kouper','ganmel','kouencho','revotenshi','galdhand','dos-pou-voice-boss','utsu','wraith','raven','mascute','dokudoku','makua','momimomi']){
    assert.ok(Object.values(result.plans).some(list=>list.some(cue=>cue.startsWith(required)&&cue.endsWith('-intro'))),required)
  }
  assert.ok(Object.values(result.plans).flat().every(cue=>result.files.some(file=>file.startsWith(cue+'.'))))
  assert.equal(result.attempts,2)
  assert.ok(result.exact)
  assert.deepEqual(errors,[])
  console.log(`${Object.keys(result.plans).length} monster plans, ${result.files.length} original assets decoded, original runtime voice recovered on retry`)
}finally{await browser?.close();await server.close()}
