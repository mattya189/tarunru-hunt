// Each suite runs in its own process, so Vite globals, mock saves and test fixtures never cross suites.
import {execFileSync} from 'node:child_process'
const suites=[
  ['test-story-progression'],['test-investigation-field-catalog'],['check-asset-origin'],
  ['check-save-and-skins'],['check-cosmetic-combat'],['check-content-templates'],
  ['check-story-relays'],['check-investigation-sequential'],['check-investigation-specific-browser'],
  ['check-all-quality-retry'],['test-first-quest-controls'],['test-monster-audio-roster'],['check-ranking-fullscreen']
]
if(process.argv[2])suites.push(['check-combat-parity',process.argv[2]])
for(const [name,...args] of suites){
  console.log('\n'+name)
  execFileSync(process.execPath,['tools/'+name+'.mjs',...args],{stdio:'inherit'})
}
console.log('Passed '+suites.length+' expansion suites.')
