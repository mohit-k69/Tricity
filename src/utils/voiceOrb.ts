/** Maths for the voice-mode particle sphere (VoiceOrb.tsx), kept free of the DOM. */

/** Where the voice conversation is: the sphere's colours and motion follow it. */
export type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking';

export type Rgb = readonly [number, number, number];

/**
 * Two colours per phase: the near side of the sphere glows in the first,
 * the far side fades into the second. They match the scene's background
 * blobs in index.css (.voice-scene[data-phase]).
 */
export const PHASE_COLORS: Record<VoicePhase, readonly [Rgb, Rgb]> = {
  idle: [
    [232, 196, 160],
    [150, 120, 190],
  ],
  // Warm amber into rose: Rizz is listening.
  listening: [
    [255, 196, 120],
    [255, 92, 140],
  ],
  // Cool teal into violet: Rizz is thinking.
  thinking: [
    [110, 232, 224],
    [140, 120, 255],
  ],
  // The brand's copper into coral: Rizz is speaking.
  speaking: [
    [255, 206, 128],
    [236, 104, 72],
  ],
};

/**
 * Points spread evenly over a unit sphere (a Fibonacci lattice), as
 * x, y, z triples.
 */
export function fibonacciSphere(count: number): Float32Array {
  const points = new Float32Array(count * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = count === 1 ? 0 : 1 - (2 * i) / (count - 1);
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    points[i * 3] = Math.cos(theta) * radius;
    points[i * 3 + 1] = y;
    points[i * 3 + 2] = Math.sin(theta) * radius;
  }
  return points;
}

/**
 * Moves `current` toward `target` smoothly: `rate` is how quickly (per
 * second), and the result is the same however the time is cut into frames,
 * so the motion stays smooth on 60 Hz and 120 Hz screens alike.
 */
export function approach(current: number, target: number, rate: number, dt: number): number {
  return target + (current - target) * Math.exp(-rate * dt);
}

export function mixRgb(from: Rgb, to: Rgb, amount: number): [number, number, number] {
  return [
    from[0] + (to[0] - from[0]) * amount,
    from[1] + (to[1] - from[1]) * amount,
    from[2] + (to[2] - from[2]) * amount,
  ];
}

/**
 * How lively the sphere should be right now (0-1) and how fast it turns
 * (radians per second), for a phase.
 *
 * @param time seconds since the scene opened
 * @param level the mic level (0-1) while listening
 * @param pulse 1 on each word Rizz speaks, fading toward 0
 */
export function phaseMotion(
  phase: VoicePhase,
  time: number,
  level: number,
  pulse: number,
): {energy: number; spin: number} {
  switch (phase) {
    case 'listening':
      return {
        energy: Math.min(1, 0.12 + level * 0.85 + Math.sin(time * 2.1) * 0.03),
        spin: 0.35 + level * 1.4,
      };
    case 'thinking':
      return {energy: 0.28 + Math.sin(time * 3.2) * 0.08, spin: 1.9};
    case 'speaking':
      // Word pulses where the browser reports them, a speaking rhythm otherwise.
      return {
        energy: 0.3 + Math.max(pulse * 0.55, Math.abs(Math.sin(time * 6.5)) * 0.22),
        spin: 0.7,
      };
    default:
      return {energy: 0.07 + Math.sin(time * 1.3) * 0.04, spin: 0.18};
  }
}
