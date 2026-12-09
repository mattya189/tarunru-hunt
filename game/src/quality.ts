export const qualityLabels={minimum:'最低',low:'低',medium:'中',high:'高'} as const
export type Quality=keyof typeof qualityLabels
export const isQuality=(value:unknown):value is Quality=>typeof value==='string'&&Object.hasOwn(qualityLabels,value)
// Existing effect packs own their low-quality tells; do not substitute counts used for hits.
export const effectQuality=(quality:Quality)=>quality==='minimum'?'low':quality
export const renderQuality={
  minimum:{ratio:.60,maxPixels:900_000,shadowSize:0,shadowHz:0,particles:4,sceneryHz:15},
  low:{ratio:.78,maxPixels:3_400_000,shadowSize:512,shadowHz:15,particles:6,sceneryHz:30},
  medium:{ratio:1.16,maxPixels:3_400_000,shadowSize:768,shadowHz:Infinity,particles:11,sceneryHz:Infinity},
  high:{ratio:1.78,maxPixels:3_400_000,shadowSize:1536,shadowHz:Infinity,particles:16,sceneryHz:Infinity},
} as const satisfies Record<Quality,unknown>
