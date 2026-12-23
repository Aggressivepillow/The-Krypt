/** Draws words that gather out of smoke, hold for a moment and drift apart. */
const GATHER = 2.6;
const HOLD = 1.6;
const DRIFT = 3;
export const SMOKE_SECONDS = GATHER + HOLD + DRIFT;

interface Puff { x: number; y: number; dx: number; dy: number; size: number; phase: number; delay: number }

const ease = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

/** A soft round puff in one of the stylesheet's colors. */
export function puffSprite(color = '--lilac'): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const g = sprite.getContext('2d')!;
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.35, 'rgba(0,0,0,.42)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(color).trim();
  g.fillRect(0, 0, 64, 64);
  return sprite;
}

function wordPuffs(text: string, font: string, width: number, height: number): Puff[] {
  const map = document.createElement('canvas');
  map.width = width;
  map.height = height;
  const g = map.getContext('2d', { willReadFrequently: true })!;
  const size = Math.min(width * 0.2, height * 0.3, 190);
  g.font = `${size}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, width / 2, height / 2);
  const pixels = g.getImageData(0, 0, width, height).data;
  const step = Math.max(2, Math.round(size / 42));
  const puffs: Puff[] = [];
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (pixels[(y * width + x) * 4 + 3]! < 128) continue;
      puffs.push({
        x, y,
        dx: (Math.random() + Math.random() - 1) * size * 1.1,
        dy: (Math.random() + Math.random() - 1) * size * 0.7,
        size: step * (1.5 + Math.random() * 1.3),
        phase: Math.random() * Math.PI * 2,
        delay: (x / width) * 0.5 + Math.random() * 0.35,
      });
    }
  }
  return puffs;
}

/** Returns a function that stops the animation. */
export function smokeText(canvas: HTMLCanvasElement, text: string, font: string, done: () => void): () => void {
  const g = canvas.getContext('2d');
  if (!g) {
    done();
    return () => {};
  }
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = width * scale;
  canvas.height = height * scale;
  const sprite = puffSprite();
  const puffs = wordPuffs(text, font, width, height);
  let frame = 0;
  let start = 0;

  const draw = (now: number) => {
    start ||= now;
    const t = (now - start) / 1000;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, width, height);
    for (const p of puffs) {
      const gathered = ease((t - p.delay) / (GATHER - 0.85));
      const gone = ease((t - GATHER - HOLD - p.delay) / (DRIFT - 0.85));
      const loose = 1 - gathered + gone;
      const alpha = gathered * (1 - gone);
      if (alpha <= 0.01) continue;
      const curl = p.phase + t * 0.7 + p.y * 0.012;
      const x = p.x + (p.dx + Math.sin(curl * 0.6 + p.x * 0.01) * 40) * loose + 30 * gone;
      const y = p.y + (p.dy + Math.cos(curl * 0.6) * 26) * loose + 40 * (1 - gathered) - 95 * gone;
      const size = p.size * (1 + loose * 7);
      g.globalAlpha = alpha * (0.05 + 0.8 * (1 - Math.min(1, loose)) ** 3);
      g.drawImage(sprite, x - size, y - size, size * 2, size * 2);
    }
    if (t < SMOKE_SECONDS) frame = requestAnimationFrame(draw);
    else {
      g.clearRect(0, 0, width, height);
      done();
    }
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}
