/** Turns a drawing into a sound. Every row is a tone, high rows first, that is heard where the row has a dot. */
const RATE = 8000;
const COLUMN = 360; // samples, so 45 ms
const LOW = 500;
const HIGH = 3500;

export function drawSound(rows: string[]): Uint8Array<ArrayBuffer> {
  const columns = rows[0]!.length * 4;
  const mix = new Float32Array(columns * COLUMN);
  rows.forEach((row, r) => {
    const step = (2 * Math.PI * (HIGH - ((HIGH - LOW) * r) / Math.max(1, rows.length - 1))) / RATE;
    const on = [...row].flatMap((digit) => [8, 4, 2, 1].map((bit) => (parseInt(digit, 16) & bit ? 1 : 0)));
    let level = 0;
    for (let i = 0; i < mix.length; i++) {
      // Fades over a few samples, because a hard edge would blur into the other rows.
      level += (on[Math.floor(i / COLUMN)]! - level) * 0.03;
      if (level > 0.001) mix[i]! += level * Math.sin(step * i + r * r);
    }
  });
  let peak = 1;
  for (const value of mix) peak = Math.max(peak, Math.abs(value));

  const file = new DataView(new ArrayBuffer(44 + mix.length * 2));
  const text = (at: number, word: string) => [...word].forEach((c, i) => file.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  file.setUint32(4, 36 + mix.length * 2, true);
  text(8, 'WAVEfmt ');
  file.setUint32(16, 16, true);
  file.setUint16(20, 1, true); // plain samples
  file.setUint16(22, 1, true); // one channel
  file.setUint32(24, RATE, true);
  file.setUint32(28, RATE * 2, true);
  file.setUint16(32, 2, true);
  file.setUint16(34, 16, true);
  text(36, 'data');
  file.setUint32(40, mix.length * 2, true);
  mix.forEach((value, i) => file.setInt16(44 + i * 2, (value / peak) * 0.6 * 32767, true));
  return new Uint8Array(file.buffer);
}
