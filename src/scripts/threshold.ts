import { asides } from '../data/krypt';
import { playDoors } from './sound';
import { smokeText } from './smoke';

const DOOR_SECONDS = 3.6;
const ENTERED = 'krypt-entered';
const MORSE = '-.- -. --- -..-';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const threshold = document.querySelector<HTMLElement>('#threshold')!;
const inside = document.querySelector<HTMLElement>('#inside')!;
const smoke = document.querySelector<HTMLCanvasElement>('#smoke')!;
const light = document.querySelector<HTMLElement>('#light')!;

let stopSmoke = () => {};
let morseTimer = 0;

// Storage can be blocked by the browser. The entrance then simply plays every time.
const remember = (value: boolean) => {
  try {
    if (value) sessionStorage.setItem(ENTERED, '1');
    else sessionStorage.removeItem(ENTERED);
  } catch { /* see above */ }
};
const remembered = () => {
  try {
    return sessionStorage.getItem(ENTERED) === '1';
  } catch {
    return false;
  }
};

function blinkMorse(): void {
  const unit = 260;
  const beats: [on: boolean, units: number][] = [];
  for (const mark of MORSE) {
    if (mark === ' ') beats.push([false, 2]);
    else beats.push([true, mark === '-' ? 3 : 1], [false, 1]);
  }
  beats.push([false, 9]);
  let i = 0;
  const next = () => {
    const [on, units] = beats[i++ % beats.length]!;
    light.classList.toggle('on', on);
    morseTimer = window.setTimeout(next, units * unit);
  };
  next();
}

function clearThreshold(): void {
  stopSmoke();
  clearTimeout(morseTimer);
  threshold.hidden = true;
  threshold.className = '';
  inside.inert = false;
  document.documentElement.classList.remove('sealed');
}

function open(): void {
  if (threshold.classList.contains('opening')) return;
  stopSmoke();
  clearTimeout(morseTimer);
  remember(true);
  threshold.classList.add('opening');
  const seconds = calm.matches ? 0.4 : DOOR_SECONDS;
  if (!calm.matches) playDoors(DOOR_SECONDS);
  window.setTimeout(() => {
    clearThreshold();
    document.querySelector<HTMLElement>('#top-title')?.focus({ preventScroll: true });
  }, seconds * 1000);
}

async function seal(): Promise<void> {
  remember(false);
  window.scrollTo(0, 0);
  threshold.hidden = false;
  threshold.className = '';
  inside.inert = true;
  document.documentElement.classList.add('sealed');
  const showEnter = () => threshold.classList.add('waiting');
  if (calm.matches) {
    threshold.classList.add('still');
    showEnter();
    return;
  }
  blinkMorse();
  try {
    await document.fonts.load('100px "Pirata One"', 'The Krypt');
  } catch { /* The fallback typeface is used. */ }
  if (threshold.hidden || threshold.classList.contains('opening')) return;
  stopSmoke = smokeText(smoke, 'The Krypt', '"Pirata One", serif', showEnter);
}

threshold.addEventListener('click', (event) => {
  event.preventDefault();
  open();
});
// The page shows no button at first, so the keyboard works without one.
document.addEventListener('keydown', (event) => {
  if (threshold.hidden || event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  open();
});
document.addEventListener('krypt:seal', () => {
  if (location.hash) history.replaceState(null, '', location.pathname);
  void seal();
});

// A link to a section, or a reload in the same visit, skips the entrance.
if (location.hash || remembered()) clearThreshold();
else void seal();

console.log(asides.console);

const title = document.title;
document.addEventListener('visibilitychange', () => {
  document.title = document.hidden ? asides.away : title;
});
