// The CSS quarter-turn maps game right to screen down and game down to screen left.
export const rotatedViewport = window.matchMedia('(orientation: portrait)')

export function gameVector(x: number, y: number) {
  return rotatedViewport.matches ? { x: y, y: -x } : { x, y }
}

export function pointOnSurface(surface: HTMLElement, event: PointerEvent) {
  const bounds = surface.getBoundingClientRect()
  return rotatedViewport.matches
    ? { x: event.clientY - bounds.top, y: bounds.right - event.clientX }
    : { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
}
