import {useEffect, useRef, type RefObject} from 'react';
import {useLatestRef} from '../../hooks/useLatestRef';
import {
  approach,
  fibonacciSphere,
  mixRgb,
  PHASE_COLORS,
  phaseMotion,
  type VoicePhase,
} from '../../utils/voiceOrb';

const TAU = Math.PI * 2;
/** Brightness steps for the dots, from the far side (dim) to the near side. */
const DEPTH_STEPS = 14;

/**
 * Rizz's voice: a sphere of glowing particles that drifts, breathes and
 * ripples with the conversation.
 * - listening: ripples with the buyer's voice (mic level)
 * - thinking: flattens and twists into a spinning ring, like a galaxy
 * - speaking: waves roll over it with each word Rizz says
 * It leans toward the pointer or finger. Drawn on a canvas each frame, so
 * the motion never re-renders React; it also sets --energy on the scene so
 * the background breathes along.
 */
export function VoiceOrb({
  phase,
  levelRef,
  pulseRef,
  sceneRef,
}: {
  phase: VoicePhase;
  levelRef: RefObject<number>;
  pulseRef: RefObject<number>;
  sceneRef: RefObject<HTMLElement | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useLatestRef(phase);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const calm = reduceMotion ? 0.35 : 1;
    const points = fibonacciSphere(reduceMotion ? 520 : 1000);
    const count = points.length / 3;

    let width = 0;
    let height = 0;
    let scale = 1;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      scale = Math.min(2, window.devicePixelRatio || 1);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
    };
    resize();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    observer?.observe(canvas);

    // Lean toward the pointer (or finger), and settle back when it lifts.
    let leanX = 0;
    let leanY = 0;
    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const reach = Math.max(rect.width, 1);
      leanX = Math.max(-1, Math.min(1, (event.clientX - rect.left - rect.width / 2) / reach));
      leanY = Math.max(-1, Math.min(1, (event.clientY - rect.top - rect.height / 2) / reach));
    };
    const onPointerEnd = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') {
        leanX = 0;
        leanY = 0;
      }
    };
    const onPointerLeave = () => {
      leanX = 0;
      leanY = 0;
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
    document.documentElement.addEventListener('pointerleave', onPointerLeave);

    const near: [number, number, number] = [...PHASE_COLORS[phaseRef.current][0]];
    const far: [number, number, number] = [...PHASE_COLORS[phaseRef.current][1]];
    const styles: string[] = Array.from({length: DEPTH_STEPS}, () => '');
    let energy = 0;
    let angle = 0;
    let ring = 0; // 0 = sphere, 1 = the thinking ring
    let wave = 0; // how much the speaking waves show
    let tiltX = 0;
    let tiltY = 0;
    let time = 0;
    let last = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      time += dt * calm;
      const currentPhase = phaseRef.current;
      const pulse = (pulseRef.current ?? 0) * Math.exp(-6 * dt);
      pulseRef.current = pulse;

      const motion = phaseMotion(currentPhase, time, levelRef.current ?? 0, pulse);
      energy = approach(energy, motion.energy * calm, 9, dt);
      angle = (angle + motion.spin * calm * dt) % TAU;
      ring = approach(ring, currentPhase === 'thinking' ? 1 : 0, 3.2, dt);
      wave = approach(wave, currentPhase === 'speaking' ? 1 : 0, 4, dt);
      tiltX = approach(tiltX, leanY * 0.5, 3.5, dt);
      tiltY = approach(tiltY, leanX * 0.6, 3.5, dt);
      const [targetNear, targetFar] = PHASE_COLORS[currentPhase];
      for (let c = 0; c < 3; c += 1) {
        near[c] = approach(near[c], targetNear[c], 2.6, dt);
        far[c] = approach(far[c], targetFar[c], 2.6, dt);
      }
      sceneRef.current?.style.setProperty('--energy', energy.toFixed(3));

      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.globalCompositeOperation = 'source-over';
      context.clearRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) * 0.3 * (1 + energy * 0.16);

      // A soft glow behind the particles.
      const glow = context.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.7);
      glow.addColorStop(0, `rgba(${near.map(Math.round).join(',')},${0.3 + energy * 0.35})`);
      glow.addColorStop(0.45, `rgba(${far.map(Math.round).join(',')},${0.12 + energy * 0.16})`);
      glow.addColorStop(1, `rgba(${far.map(Math.round).join(',')},0)`);
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);

      for (let step = 0; step < DEPTH_STEPS; step += 1) {
        const depth = step / (DEPTH_STEPS - 1);
        const [r, g, b] = mixRgb(far, near, depth);
        const alpha = 0.12 + depth * 0.88;
        styles[step] =
          `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${alpha.toFixed(2)})`;
      }

      // Overlapping dots add up to light, like a real glow.
      context.globalCompositeOperation = 'lighter';
      // Gentle, low-frequency shaping keeps the surface fluid, never lumpy;
      // the voice shows mostly in size, brightness and glow.
      const amplitude = 0.02 + energy * 0.12;
      const spin = angle + tiltY;
      const pitch = 0.32 + ring * 0.78 + tiltX;
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      const dotScale = 1 + energy * 0.35;

      for (let i = 0; i < count; i += 1) {
        const x = points[i * 3];
        const y = points[i * 3 + 1];
        const z = points[i * 3 + 2];

        // A smooth, slowly changing field pushes each dot in or out.
        const field =
          Math.sin(x * 1.9 + time * 1.1) *
          Math.sin(y * 2.3 - time * 0.9) *
          Math.sin(z * 2.1 + time * 0.7);
        const roll = Math.sin(y * 5 - time * 5) * wave * (0.015 + energy * 0.04);
        const push = 1 + field * amplitude + roll;
        let px = x * push;
        let py = y * push;
        let pz = z * push;

        if (ring > 0.001) {
          // Thinking: the sphere flattens and widens into a ring.
          const spread = 1 + ring * (0.42 + 0.05 * Math.sin(time * 2 + y * 4));
          px *= spread;
          pz *= spread;
          py *= 1 - ring * 0.9;
        }

        // Turn around the vertical axis (twisted into spiral arms while
        // thinking), then tip toward the viewer.
        const turn = spin + ring * y * 2.4;
        const cosA = Math.cos(turn);
        const sinA = Math.sin(turn);
        const rx = px * cosA + pz * sinA;
        const rz = -px * sinA + pz * cosA;
        const ry = py * cosP - rz * sinP;
        const rz2 = py * sinP + rz * cosP;

        const perspective = 3 / (3 - rz2);
        const sx = cx + rx * radius * perspective;
        const sy = cy + ry * radius * perspective;
        const depth = Math.max(0, Math.min(1, (rz2 + 1.3) / 2.6));
        context.fillStyle = styles[Math.round(depth * (DEPTH_STEPS - 1))];
        context.beginPath();
        context.arc(sx, sy, (0.45 + depth * 1.25) * dotScale, 0, TAU);
        context.fill();
      }

      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [phaseRef, levelRef, pulseRef, sceneRef]);

  return <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />;
}
