/** Steam and rust thrown out along the seam when the airlock's seal breaks. */
import { puffSprite } from './smoke';

interface Bit { x: number; y: number; vx: number; vy: number; size: number; born: number; life: number; rust: boolean }

/** `breaks` is when the seal lets go, in seconds from now. Returns a function that stops it. */
export function vent(canvas: HTMLCanvasElement, breaks: number, seconds: number): () => void {
  const width = (canvas.width = canvas.clientWidth);
  const height = (canvas.height = canvas.clientHeight);
  const g = canvas.getContext('2d');
  if (!g) return () => {};
  const sprite = puffSprite('--ash');
  const flake = getComputedStyle(document.documentElement).getPropertyValue('--rock-5').trim();
  const unit = height / 1000;
  const spread = (size: number) => (Math.random() - 0.5) * size;

  const bits: Bit[] = [];
  for (let i = 0; i < 130; i++) {
    const side = i % 2 ? 1 : -1;
    bits.push({
      x: width / 2, y: Math.random() * height, vx: side * (120 + Math.random() * 420) * unit, vy: spread(90) * unit,
      size: (50 + Math.random() * 110) * unit, born: breaks + Math.random() ** 2 * 1.1, life: 0.7 + Math.random() * 1.1, rust: false,
    });
  }
  for (let i = 0; i < 150; i++) {
    bits.push({
      x: width / 2 + spread(70 * unit), y: Math.random() * height * 0.8, vx: spread(150) * unit, vy: Math.random() * 40 * unit,
      size: (1.5 + Math.random() * 4.5) * unit, born: breaks + Math.random() * 1.6, life: 1.6, rust: true,
    });
  }

  let frame = 0;
  const start = performance.now();
  const draw = (now: number) => {
    const t = (now - start) / 1000;
    g.clearRect(0, 0, width, height);
    if (t > seconds) return;
    for (const b of bits) {
      const age = t - b.born;
      if (age < 0 || age > b.life) continue;
      const k = age / b.life;
      if (b.rust) {
        g.globalAlpha = 1 - k;
        g.fillStyle = flake;
        g.fillRect(b.x + b.vx * age, b.y + b.vy * age + 480 * unit * age * age, b.size, b.size * 0.7);
      } else {
        // Steam leaves fast, then hangs and swells.
        const reach = (1 - Math.exp(-3 * age)) / 3;
        const size = b.size * (0.5 + 2.4 * k);
        g.globalAlpha = 0.32 * Math.min(1, age * 12) * (1 - k);
        g.drawImage(sprite, b.x + b.vx * reach * 2 - size / 2, b.y + b.vy * age - size / 2, size, size);
      }
    }
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    g.clearRect(0, 0, width, height);
  };
}
