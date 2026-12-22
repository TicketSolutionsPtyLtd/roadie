import type { RecordCoordinates } from './types'

// The earth's mean radius. Search indexes use much the same, so a record right
// on the edge of a circle can differ between them.
const EARTH_METERS = 6_371_000

const radians = (degrees: number) => (degrees * Math.PI) / 180

/** The distance along the ground between two points, taking the earth as a sphere. */
export function metersBetween(a: RecordCoordinates, b: RecordCoordinates) {
  const lat = radians(b.lat - a.lat) / 2
  const lng = radians(b.lng - a.lng) / 2
  const chord =
    Math.sin(lat) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(lng) ** 2
  return 2 * EARTH_METERS * Math.asin(Math.min(1, Math.sqrt(chord)))
}

const inside = (value: unknown, limit: number): value is number =>
  typeof value === 'number' && Math.abs(value) <= limit

/** The points a row's coordinates hold: one, a list, or none that can be read. */
export function recordPoints(value: unknown): RecordCoordinates[] {
  return (Array.isArray(value) ? value : [value]).filter(
    (point): point is RecordCoordinates =>
      typeof point === 'object' &&
      point !== null &&
      inside(point.lat, 90) &&
      inside(point.lng, 180)
  )
}
