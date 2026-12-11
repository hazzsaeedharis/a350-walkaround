// An airborne, coordinated-turn demonstration. All internal distances are metres and angles radians.
export const initialFlight = () => ({
  x: 0,
  z: 0,
  altitude: 1700,
  speed: 122,
  pitch: 0,
  bank: 0,
  heading: 0,
  ended: false,
});
export type Flight = ReturnType<typeof initialFlight>;
export type Commands = { pitch: number; bank: number; throttle: number };
const clip = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
export function advanceFlight(f: Flight, c: Commands, elapsed: number) {
  if (f.ended) return;
  const dt = clip(elapsed, 0, 0.08),
    ease = 1 - Math.exp(-dt * 1.1);
  f.bank += (clip(c.bank, -1, 1) * 0.84 - f.bank) * ease;
  f.pitch += (clip(c.pitch, -1, 1) * 0.22 - f.pitch) * ease;
  f.speed = clip(
    f.speed +
      ((78 + clip(c.throttle, 0, 1) * 107 - f.speed) * 0.065 -
        9.81 * Math.sin(f.pitch)) *
        dt,
    55,
    205,
  );
  f.heading =
    (f.heading + ((9.81 * Math.tan(f.bank)) / f.speed) * dt + Math.PI * 2) %
    (Math.PI * 2);
  f.x += f.speed * Math.cos(f.pitch) * Math.cos(f.heading) * dt;
  f.z += f.speed * Math.cos(f.pitch) * Math.sin(f.heading) * dt;
  f.altitude = clip(f.altitude + f.speed * Math.sin(f.pitch) * dt, 0, 7000);
  if (f.altitude === 0) f.ended = true;
}
