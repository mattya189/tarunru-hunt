// These times count the full recording, including in-game hitstop.
export const huntMovies=[
  {id:'reaper-safe',hunter:'reaper',name:'死神',style:'標準',ticks:14395},
  {id:'mimic-safe',hunter:'mimic',name:'ミミック',style:'標準',ticks:7973},
] as const

export type HuntMovie=(typeof huntMovies)[number]
