export const defaultFieldId = 'FIELD_001'

export interface Obstacle { x: number; z: number; radius: number; height: number }
type Spawn = readonly [x: number, z: number]
type ViewSizes = { portrait: number; landscape: number; victory: number }
export interface FieldCamera {
  pitch: number
  distance: ViewSizes
  focusHeight: ViewSizes
  targetTracking?: { fraction: number; distance: number }
  closeDistance?: number
}

import type { InvestigationFieldOptions } from './investigation/space/fields'

export interface FieldData {
  investigation?: InvestigationFieldOptions
  name: string
  radius: number
  heightAt?:(x:number,z:number)=>number
  boundary?: 'square'
  playerSpawn: Spawn
  monsterSpawn: Spawn
  obstacles?: readonly Obstacle[]
  background: string
  fog: { color: string; density: number }
  lighting: {
    sky: number
    ground: number
    fill: number
    sun?: { color: number; intensity: number; position: readonly [number, number, number] }
  }
  ambiance?: { path: string; volume: number }
  camera?: FieldCamera
  landscape: 'shore' | 'summit' | 'deepwood' | {
    path: string; scale: number; floor: number; surround?: number; kind?: 'cinema' | 'city' | 'canal' | 'night-shore'
  }
}

const fields = {
  FIELD_001: {
    name: '夕凪の石浜', radius: 24, playerSpawn: [0, 8], monsterSpawn: [0, -2],
    background: '#a0afb0', fog: { color: '#a6ada5', density: .018 },
    lighting: { sky: 0xc9e4ec, ground: 0x665044, fill: 2.05 },
    landscape: 'shore',
  },
  FIELD_002: {
    // The scaled stone floor reaches ±26 m. The perimeter masonry starts at ±25.28 m.
    name: '古代神殿跡地', radius: 25.28, boundary: 'square', playerSpawn: [0, 8], monsterSpawn: [0, -2],
    background: '#9faeb0', fog: { color: '#9faeb0', density: .017 },
    lighting: {
      sky: 0xe2edf3, ground: 0x66675c, fill: 1.75,
      sun: { color: 0xffe0b4, intensity: 2.65, position: [-25, 35, -30] },
    },
    ambiance: { path: 'fields/ancient-temple-wind.mp3', volume: .27 },
    landscape: { path: 'fields/ancient-temple.glb', scale: 1.3, floor: 0, surround: 0x54584b },
    camera: {
      pitch: .54,
      distance: { portrait: 12, landscape: 11, victory: 10 },
      focusHeight: { portrait: 2.55, landscape: 2.2, victory: 1.8 },
      targetTracking: { fraction: .15, distance: 2.1 },
      closeDistance: .85,
    },
  },
  FIELD_003: {
    name: '神の山頂', radius: 18, playerSpawn: [0, 7.5], monsterSpawn: [0, .5],
    background: '#a39aba', fog: { color: '#a598c3', density: .012 },
    lighting: { sky: 0xdad8ff, ground: 0x66577b, fill: 2.05 },
    landscape: 'summit',
    camera: {
      pitch: .52,
      distance: { portrait: 25, landscape: 22, victory: 16 },
      focusHeight: { portrait: 4.7, landscape: 4.7, victory: 2.9 },
      targetTracking: { fraction: .38, distance: 5 },
    },
  },
  FIELD_004: {
    // The level paving continues to ±35 m before the garden terrain begins.
    name: '平安廃墟', radius: 30, boundary: 'square', playerSpawn: [0, 9], monsterSpawn: [0, -4],
    background: '#b2a1ba', fog: { color: '#b7a7bf', density: .015 },
    lighting: {
      sky: 0xffe2ec, ground: 0x675d76, fill: 1.85,
      sun: { color: 0xffd3ab, intensity: 2.45, position: [-25, 34, -24] },
    },
    landscape: { path: 'fields/heian-ruins.glb', scale: 1, floor: 0, surround: 0x5d5b50 },
    camera: {
      pitch: .36,
      distance: { portrait: 11.5, landscape: 10.5, victory: 10 },
      focusHeight: { portrait: 2.5, landscape: 2.15, victory: 1.8 },
      targetTracking: { fraction: .14, distance: 1.9 },
      closeDistance: .7,
    },
  },
  FIELD_005: {
    investigation:{dedicated:["field.005.root-rise","field.005.poison-flower","field.005.predator-lure"],walkable:(x:number,z:number,r:number)=>Math.hypot(x,z)+r<=24},
    name: '深緑の密林', radius: 30, playerSpawn: [0, 9], monsterSpawn: [0, -4],
    background: '#8daca0', fog: { color: '#83a194', density: .0105 },
    lighting: {
      sky: 0xddeac5, ground: 0x67704c, fill: 1.85,
      sun: { color: 0xffe0a1, intensity: 2.05, position: [-25, 38, -29] },
    },
    landscape: 'deepwood',
    camera: {
      pitch: .26,
      distance: { portrait: 11, landscape: 10, victory: 9 },
      focusHeight: { portrait: 2.4, landscape: 2.15, victory: 1.8 },
      targetTracking: { fraction: .14, distance: 1.8 },
      closeDistance: .8,
    },
  },
  FIELD_006: {
    // The decorative perimeter starts outside the camera's movement around the open plaza.
    name: 'シネマワールド', radius: 32, boundary: 'square', playerSpawn: [0, 10], monsterSpawn: [0, -6],
    background: '#92c8eb', fog: { color: '#b4d5e9', density: .0058 },
    lighting: {
      sky: 0xe2f4ff, ground: 0xa9937d, fill: 1.45,
      sun: { color: 0xffe9cd, intensity: 2.35, position: [-28, 43, 24] },
    },
    landscape: { kind: 'cinema', path: 'fields/cinema-world.glb', scale: 1, floor: 0 },
    camera: {
      pitch: .34,
      distance: { portrait: 13, landscape: 12, victory: 11 },
      focusHeight: { portrait: 3.1, landscape: 2.75, victory: 2.15 },
      targetTracking: { fraction: .15, distance: 2 },
      closeDistance: .85,
    },
  },
  FIELD_007: {
    // The roads and crossings fill the battle circle. The closest buildings start beyond it.
    name: '大都会の真ん中', radius: 33, playerSpawn: [0, 10], monsterSpawn: [0, -5],
    background: '#abd6f8', fog: { color: '#b5d5ef', density: .0042 },
    lighting: {
      sky: 0xe4f3ff, ground: 0x888080, fill: 1.7,
      sun: { color: 0xffecd6, intensity: 2.45, position: [-30, 44, 28] },
    },
    landscape: { kind: 'city', path: 'fields/tokyo-scramble.glb', scale: 1, floor: 0 },
  },
  FIELD_008: {
    investigation:{walkable:(x:number,z:number,r:number)=>Math.abs(x)+r<=12.5 && Math.abs(z)+r<=18},
    // The bridge deck and its approaches give a continuous level floor inside this square.
    name: '街中の川', radius: 21.8, boundary: 'square', playerSpawn: [0, 7.5], monsterSpawn: [0, -3],
    background: '#abd5f2', fog: { color: '#b8d8ed', density: .005 },
    lighting: {
      sky: 0xe4f4ff, ground: 0x90908c, fill: 1.72,
      sun: { color: 0xffebd6, intensity: 2.45, position: [-27, 43, 22] },
    },
    landscape: { kind: 'canal', path: 'fields/naniwa-dotonbori.glb', scale: 1, floor: 0 },
    camera: {
      pitch: .40,
      distance: { portrait: 12, landscape: 10.6, victory: 9.5 },
      focusHeight: { portrait: 2.4, landscape: 2.25, victory: 2 },
      targetTracking: { fraction: .16, distance: 2 },
    },
  },
  FIELD_009: {
    name: '石浜・月夜', radius: 20, playerSpawn: [0, 8], monsterSpawn: [0, -2],
    background: '#18283d', fog: { color: '#314359', density: .0018 },
    lighting: {
      sky: 0xd1e3ff, ground: 0x68768b, fill: 1.45,
      sun: { color: 0xd9e9ff, intensity: 1.65, position: [10, 25, -30] },
    },
    landscape: { kind: 'night-shore', path: 'fields/ishihama-night.glb', scale: 1, floor: 0 },
  },
} as const satisfies Record<string, FieldData>

export type FieldId = keyof typeof fields | `FIELD_${number}`
const catalog=new Map<string,FieldData>(Object.entries(fields))
const additions=import.meta.glob<FieldData>('./content/fields/*/field.ts',{eager:true,import:'default'})
for(const [path,field] of Object.entries(additions)){
  const id=path.split('/').at(-2)!
  if(!/^FIELD_[0-9]+$/.test(id)||catalog.has(id)||!field.name||!(field.radius>0))throw Error('Invalid field '+id)
  catalog.set(id,field)
}
export type RegisteredField = FieldData & { id: FieldId }

export function fieldFor(id: FieldId = defaultFieldId): RegisteredField {
  const resolved=catalog.has(id)?id:defaultFieldId
  return {id:resolved,...catalog.get(resolved)!}
}

export const registeredFieldIds=Object.freeze([...catalog.keys()] as FieldId[])
// Historical seed order is an immutable save contract; new maps never join this list.
export const historicalInvestigationFields=Object.freeze(['FIELD_001','FIELD_002','FIELD_003','FIELD_004','FIELD_005','FIELD_006','FIELD_007','FIELD_008','FIELD_009'] as const satisfies readonly FieldId[])
export function investigationFieldVerified(field:RegisteredField) {
  if(historicalInvestigationFields.some(id=>id===field.id))return field.investigation?.questVerified??true
  return field.investigation?.questVerified===true && !!field.investigation.supportedMonsters?.length
}
