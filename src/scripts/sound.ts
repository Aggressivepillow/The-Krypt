/** Stone grinding on stone, made in the browser so that no audio file is needed. */
export function playDoors(seconds: number): void {
  let ctx: AudioContext;
  try {
    ctx = new AudioContext();
  } catch {
    return; // Sound is decoration: without an audio device the doors still open.
  }
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(rate * seconds), rate);
  const data = buffer.getChannelData(0);
  let rumble = 0;
  let grain = 0;
  let catchLevel = 1;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    const white = Math.random() * 2 - 1;
    rumble = (rumble + 0.02 * white) / 1.02;
    // Stone catches and slips: the level jumps to a new value about 28 times a second.
    if (i % Math.floor(rate / 28) === 0) catchLevel = 0.35 + Math.random() * 0.65;
    grain += (catchLevel - grain) * 0.002;
    const envelope = Math.min(1, t / 0.35) * Math.min(1, (seconds - t) / 0.7);
    data[i] = (rumble * 3.2 + white * 0.05) * grain * envelope;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 620;
  const gain = ctx.createGain();
  gain.gain.value = 0.7;
  source.connect(lowpass).connect(gain).connect(ctx.destination);

  // The doors come to rest with one low thud.
  const thud = ctx.createOscillator();
  const thudGain = ctx.createGain();
  const end = ctx.currentTime + seconds - 0.45;
  thud.frequency.setValueAtTime(72, end);
  thud.frequency.exponentialRampToValueAtTime(30, end + 0.5);
  thudGain.gain.setValueAtTime(0.0001, end);
  thudGain.gain.exponentialRampToValueAtTime(0.6, end + 0.02);
  thudGain.gain.exponentialRampToValueAtTime(0.0001, end + 0.8);
  thud.connect(thudGain).connect(ctx.destination);

  source.start();
  thud.start(end);
  thud.stop(end + 0.9);
  thud.onended = () => void ctx.close();
}
