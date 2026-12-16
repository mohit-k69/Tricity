import {useCallback, useEffect, useRef} from 'react';

type AudioContextConstructor = typeof AudioContext;

interface Meter {
  stream: MediaStream;
  context: AudioContext;
  frame: number;
}

/**
 * The microphone's loudness (0 to 1), for animations that react to the
 * voice. The level lives in a ref, updated every frame, so reading it never
 * re-renders. Nothing is recorded or sent anywhere: the audio only feeds a
 * local analyser.
 */
export function useAudioLevel() {
  const levelRef = useRef(0);
  const meterRef = useRef<Meter | null>(null);
  // Bumped by stop(), so a start() still waiting for permission gives up.
  const generationRef = useRef(0);

  const stop = useCallback(() => {
    generationRef.current += 1;
    const meter = meterRef.current;
    meterRef.current = null;
    levelRef.current = 0;
    if (!meter) return;
    cancelAnimationFrame(meter.frame);
    for (const track of meter.stream.getTracks()) track.stop();
    void meter.context.close().catch(() => {});
  }, []);

  /** Starts metering; resolves false when the mic or Web Audio isn't available. */
  const start = useCallback(async (): Promise<boolean> => {
    if (meterRef.current) return true;
    const Context =
      window.AudioContext ??
      (window as typeof window & {webkitAudioContext?: AudioContextConstructor}).webkitAudioContext;
    if (!navigator.mediaDevices?.getUserMedia || !Context) return false;

    const generation = generationRef.current;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {echoCancellation: true, noiseSuppression: true},
      });
    } catch {
      return false;
    }
    if (generation !== generationRef.current) {
      for (const track of stream.getTracks()) track.stop();
      return false;
    }

    const context = new Context();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.5;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);

    const meter: Meter = {stream, context, frame: 0};
    const tick = () => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) {
        const centred = (sample - 128) / 128;
        sum += centred * centred;
      }
      // Speech sits around 0.02-0.2 RMS; stretch it to fill 0-1.
      const loudness = Math.min(1, Math.sqrt(sum / samples.length) * 6);
      // Rise fast, fall slowly, so the animation feels alive but not jittery.
      const previous = levelRef.current;
      levelRef.current =
        loudness > previous ? previous + (loudness - previous) * 0.6 : previous * 0.9;
      meter.frame = requestAnimationFrame(tick);
    };
    meter.frame = requestAnimationFrame(tick);
    meterRef.current = meter;
    return true;
  }, []);

  useEffect(() => stop, [stop]);

  return {levelRef, start, stop};
}
