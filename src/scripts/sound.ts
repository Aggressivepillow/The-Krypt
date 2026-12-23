/** An old airlock giving way, made in the browser so that no audio file is needed. Returns a function that stops it. */
export function playAirlock(at: { ring: number[]; breaks: number; grind: number; end: number }): () => void {
  let ctx: AudioContext;
  try {
    ctx = new AudioContext();
  } catch {
    return () => {}; // Sound is decoration: without an audio device the doors still open.
  }
  const zero = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.value = 0.75;
  out.connect(ctx.destination);

  const rate = ctx.sampleRate;
  const noise = ctx.createBuffer(1, rate * 3, rate);
  const data = noise.getChannelData(0);
  let hold = 0;
  let grain = 0;
  // Rusted metal catches and slips: the level jumps to a new value about 24 times a second.
  for (let i = 0; i < data.length; i++) {
    if (i % Math.floor(rate / 24) === 0) hold = 0.2 + Math.random() * 0.8;
    grain += (hold - grain) * 0.003;
    data[i] = (Math.random() * 2 - 1) * grain;
  }

  /** Noise through a filter, with its loudness given as [second, level] points. */
  const hush = (type: BiquadFilterType, frequency: number, q: number, points: [number, number][]) => {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, zero);
    for (const [t, level] of points) gain.gain.linearRampToValueAtTime(level, zero + t);
    source.connect(filter).connect(gain).connect(out);
    source.start(zero + points[0]![0]);
    source.stop(zero + points.at(-1)![0]);
  };
  const clunk = (t: number, pitch: number, level: number) => {
    for (const [ratio, share, tail] of [[1, 1, 0.35], [5.7, 0.16, 0.5], [8.9, 0.09, 0.3]] as const) {
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.frequency.setValueAtTime(pitch * ratio * (ratio === 1 ? 1.6 : 1), zero + t);
      if (ratio === 1) tone.frequency.exponentialRampToValueAtTime(pitch * 0.5, zero + t + tail);
      gain.gain.setValueAtTime(level * share, zero + t);
      gain.gain.exponentialRampToValueAtTime(0.0001, zero + t + tail);
      tone.connect(gain).connect(out);
      tone.start(zero + t);
      tone.stop(zero + t + tail);
    }
  };

  const { ring, breaks, grind, end } = at;
  for (const [i, t] of ring.entries()) {
    hush('bandpass', 420, 2, [[t - 0.26, 0], [t - 0.18, 0.5], [t, 0]]);
    clunk(t, 88 - i * 12, 0.55);
  }
  // Pressure lets go.
  hush('highpass', 2400, 0.4, [[breaks, 0], [breaks + 0.03, 0.42], [breaks + 0.5, 0.13], [breaks + 1.7, 0]]);
  clunk(breaks, 58, 0.8);
  // The halves drag along their rails.
  hush('lowpass', 210, 1, [[grind, 0], [grind + 0.25, 1.5], [end - 0.4, 1.2], [end, 0]]);
  hush('bandpass', 1150, 14, [[grind, 0], [grind + 0.3, 0.5], [grind + 0.7, 0.05], [grind + 1.1, 0.4], [end - 0.3, 0]]);
  clunk(end - 0.12, 44, 0.9);

  const close = () => { if (ctx.state !== 'closed') void ctx.close(); };
  const timer = window.setTimeout(close, (end + 0.8) * 1000);
  return () => {
    clearTimeout(timer);
    close();
  };
}
