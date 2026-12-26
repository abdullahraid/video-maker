// Pure functions. Every frame can be rendered independently, including a range.
export const clamp = u => Math.max(0, Math.min(1, u))
export const mix = (a, b, u) => a + (b - a) * u
export const progress = (t, a, b) => clamp((t - a) / (b - a))
export const smooth = u => u * u * (3 - 2 * u)

// Integral of a smoothstep velocity ramp, then cruise, then brake.
// Both velocity and acceleration are zero at the limits.
export function travel(u, ramp = .32) {
  if (!(ramp > 0 && ramp <= .5)) throw Error('Ramp must be in (0, 0.5]')
  const x = Math.min(clamp(u), 1 - clamp(u))
  const v = x / ramp
  const d = (x < ramp ? ramp * v ** 3 * (1 - .5 * v) : x - ramp / 2) / (1 - ramp)
  return u <= .5 ? d : 1 - d
}

// Moves may overlap. Add displacements, interpolating magnification in log space.
export function camera(t, initial, moves) {
  let [x, y, z] = initial
  let prev = initial
  for (const [a, b, nx, ny, nz, ramp] of moves) {
    if (!(b > a && nz > 0 && z > 0)) throw Error('Invalid camera move')
    const u = travel(progress(t, a, b), ramp)
    x += (nx - prev[0]) * u
    y += (ny - prev[1]) * u
    z *= (nz / prev[2]) ** u
    prev = [nx, ny, nz]
  }
  return [x, y, z]
}

export function through(ctx, [x, y, zoom], cx, cy, paint) {
  ctx.save()
  try {
    ctx.translate(cx, cy)
    ctx.scale(zoom, zoom)
    ctx.translate(-x, -y)
    paint()
  } finally { ctx.restore() }
}

// Map an updated take to design seconds. Keep captions on the original playback clock.
export function retime(t, anchors, radius = 0) {
  if (!anchors.length) return t
  function map(s) {
    const i = anchors.findIndex(([time]) => time >= s)
    if (i <= 0) {
      const [time, design] = anchors[i === 0 ? 0 : anchors.length - 1]
      return design + s - time
    }
    const [a, x] = anchors[i - 1], [b, y] = anchors[i]
    return mix(x, y, (s - a) / (b - a))
  }
  if (!radius) return map(t)
  let sum = 0
  for (let i = -15; i <= 15; i++)
    sum += map(t + radius * i / 16) * (1 + Math.cos(Math.PI * i / 16))
  return sum / 32
}
