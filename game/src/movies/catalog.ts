// These times count the full recording, including in-game hitstop.
export const huntMovies=[
  {id:'reaper-fast',hunter:'reaper',name:'死神',style:'収録最速',ticks:8330},
  {id:'reaper-safe',hunter:'reaper',name:'死神',style:'クリア重視',ticks:14395},
  {id:'mimic-fast',hunter:'mimic',name:'ミミック',style:'収録最速',ticks:7880},
  {id:'mimic-safe',hunter:'mimic',name:'ミミック',style:'クリア重視',ticks:7973},
] as const

export type HuntMovie=(typeof huntMovies)[number]
