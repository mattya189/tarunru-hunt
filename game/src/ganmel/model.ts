import { Group, Object3D } from 'three'
import { pivotHeight } from './config'

export function prepareGanmel(scene: Group) {
  const pivot = new Group()
  const body = new Group()
  const head = new Object3D()
  const grip = new Object3D()
  head.name = 'GanmelHead'
  head.position.set(-.055, 1.82, .035)
  grip.name = 'GanmelGrip'
  grip.position.set(0, .77, 0)
  body.position.y = -pivotHeight
  body.add(...scene.children)
  body.add(head, grip)
  pivot.position.y = pivotHeight
  pivot.add(body)
  scene.add(pivot)
  return pivot
}
