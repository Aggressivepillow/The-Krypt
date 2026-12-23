import { extras } from '../data/krypt';

/** Terminal toys that nobody needs. Anyone can read them here, and none of them touches the trail. */

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TRIES = 8;
const JUMP_MS = 1900;

/** Goes through a list in a random order, so that nothing repeats until all of it was said. */
function shuffled<T>(list: T[]): () => T {
  let rest: T[] = [];
  return () => {
    if (!rest.length) rest = [...list];
    return rest.splice(Math.floor(Math.random() * rest.length), 1)[0]!;
  };
}
const nextScan = shuffled(extras.scan);
const nextHail = shuffled(extras.hail);

// The lock: four different digits.
let lock = '';
let left = 0;

function crack(): string[] {
  const digits = shuffled([...'0123456789']);
  lock = digits() + digits() + digits() + digits();
  left = TRIES;
  return [extras.crack.start];
}

function tryLock(guess: string): string[] {
  const { crack: text } = extras;
  if (guess.length !== 4 || new Set(guess).size !== 4) return [text.shape];
  if (guess === lock) {
    lock = '';
    return [text.open];
  }
  left--;
  const placed = [...guess].filter((digit, i) => digit === lock[i]).length;
  const misplaced = [...guess].filter((digit) => lock.includes(digit)).length - placed;
  const lines = [`${placed} ${text.placed}, ${misplaced} ${text.misplaced}. ${text.left}: ${left}.`];
  if (left === 0) {
    lines.push(`${text.shut} ${lock}.`);
    lock = '';
  }
  return lines;
}

/** Stars stretch across the page, then it stops at another section. */
let jumping = false;
function jump(say: (lines: string[]) => void): void {
  if (jumping) return;
  jumping = true;
  const arrive = () => {
    const places = [...document.querySelectorAll<HTMLElement>('main section[id]')];
    places[Math.floor(Math.random() * places.length)]?.scrollIntoView({ behavior: 'instant' });
    say([extras.arrived]);
    jumping = false;
  };
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (calm.matches || !context) return arrive();

  canvas.className = 'jump';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  document.body.append(canvas);
  const { width, height } = canvas;
  const styles = getComputedStyle(document.documentElement);
  const colors = ['--bone', '--lilac', '--rock-5'].map((name) => styles.getPropertyValue(name));
  const night = styles.getPropertyValue('--night');
  const reach = Math.hypot(width, height) / 2;
  const stars = Array.from({ length: 260 }, (_, i) => ({
    angle: Math.random() * Math.PI * 2, from: Math.random(), color: colors[i % colors.length]!,
  }));
  const began = performance.now();
  let arrived = false;
  const draw = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - began) / JUMP_MS));
    if (t >= 0.8 && !arrived) {
      arrived = true;
      arrive();
    }
    if (t === 1) return canvas.remove();
    context.globalAlpha = 1;
    context.clearRect(0, 0, width, height);
    // Fades in over the page, and out again at the new place.
    context.globalAlpha = Math.min(1, t / 0.15, (1 - t) / 0.2);
    context.fillStyle = night;
    context.fillRect(0, 0, width, height);
    const speed = t ** 3;
    for (const star of stars) {
      const near = ((star.from + speed * 1.6) % 1) * reach;
      const far = near + 1.5 + speed * reach * 0.7;
      context.strokeStyle = star.color;
      context.lineWidth = 0.6 + (near / reach) * 1.8;
      context.beginPath();
      context.moveTo(width / 2 + Math.cos(star.angle) * near, height / 2 + Math.sin(star.angle) * near);
      context.lineTo(width / 2 + Math.cos(star.angle) * far, height / 2 + Math.sin(star.angle) * far);
      context.stroke();
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

// Lights out: only a circle around the pointer, or around the focused element, stays visible.
let cover: HTMLElement | null = null;
const aim = (x: number, y: number) => {
  cover?.style.setProperty('--x', `${x}px`);
  cover?.style.setProperty('--y', `${y}px`);
};
const followPointer = (event: PointerEvent) => aim(event.clientX, event.clientY);
const followFocus = () => {
  const box = document.activeElement?.getBoundingClientRect();
  if (box) aim(box.left + Math.min(box.width / 2, 160), box.top + box.height / 2);
};

function setPower(on: boolean): void {
  if (on === !cover) return;
  if (on) {
    cover?.remove();
    cover = null;
    removeEventListener('pointermove', followPointer);
    removeEventListener('pointerdown', followPointer);
    removeEventListener('focusin', followFocus);
    return;
  }
  cover = document.createElement('div');
  cover.className = 'blackout';
  cover.setAttribute('aria-hidden', 'true');
  document.body.append(cover);
  followFocus();
  addEventListener('pointermove', followPointer);
  addEventListener('pointerdown', followPointer);
  addEventListener('focusin', followFocus);
}
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setPower(true);
});

/** Answers a typed word, or returns null when it is not one of these. */
export function answerExtra(word: string, say: (lines: string[]) => void): string[] | null {
  if (lock && /^\d+$/.test(word)) return tryLock(word);
  if (lock && word === 'abort') {
    lock = '';
    return [extras.crack.abort];
  }
  switch (word) {
    case 'scan': return nextScan();
    case 'hail': return [nextHail()];
    case 'crack': return crack();
    case 'jump':
      // After the answer is on the screen.
      setTimeout(() => jump(say));
      return [extras.jump];
    case 'blackout':
      setPower(false);
      return [extras.dark];
    case 'power':
      setPower(true);
      return [extras.lit];
    default: return null;
  }
}
