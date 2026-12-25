/** What something stands on, told from the plan of a film alone. The set itself is measured where it is drawn. */
import type { Film, Place } from './schema'

/** What is this close to the top of a thing stands on it: 6 mm. */
const LEVEL = 0.06
const rad = Math.PI / 180

/** Whether a point is over a prop, seen from above. */
function isOver({ shape, size, at, yaw }: Film['props'][number], x: number, z: number) {
  const [dx, dz] = [x - at[0], z - at[2]]
  const [cos, sin] = [Math.cos(yaw * rad), Math.sin(yaw * rad)]
  const [a, b] = [(dx * cos - dz * sin) / (size[0] / 2), (dx * sin + dz * cos) / (size[2] / 2)]
  return shape === 'box' ? Math.max(Math.abs(a), Math.abs(b)) <= 1 : a * a + b * b <= 1
}
/** The prop that something stands on whose lowest point is there, or `floor`. Undefined where it hangs in the air. */
export const groundAt = (
  { props, stage }: Pick<Film, 'props' | 'stage'>,
  { x, y, z }: Pick<Place, 'x' | 'y' | 'z'>,
): string | undefined =>
  props.find((p) => p.shape !== 'sphere' && Math.abs(p.at[1] + p.size[1] - y) < LEVEL && isOver(p, x, z))?.id ??
  (stage.floor !== null && Math.abs(y) < LEVEL ? 'floor' : undefined)
