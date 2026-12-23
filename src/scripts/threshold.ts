import { asides } from '../data/krypt';
import { playAirlock } from './sound';
import { smokeText } from './smoke';
import { vent } from './vent';

/** Seconds after the click. The animations in krypt.css follow the same times. */
const AIRLOCK = { ring: [1.25, 1.75], breaks: 2.1, grind: 2.45, end: 4.6 };
const ENTERED = 'krypt-entered';
const MORSE = '-.- -. --- -..-';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const threshold = document.querySelector<HTMLElement>('#threshold')!;
const inside = document.querySelector<HTMLElement>('#inside')!;
const smoke = document.querySelector<HTMLCanvasElement>('#smoke')!;
const steam = document.querySelector<HTMLCanvasElement>('#vent')!;
const light = document.querySelector<HTMLElement>('#light')!;

let stopSmoke = () => {};
let stopOpening = () => {};
let opened = 0;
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
  stopOpening();
  clearTimeout(morseTimer);
  threshold.hidden = true;
  threshold.className = '';
  inside.inert = false;
  document.documentElement.classList.remove('sealed');
}

function open(): void {
  if (threshold.classList.contains('opening')) {
    // A second click skips the wait. A double click does not count as one.
    if (performance.now() - opened > 600) finish();
    return;
  }
  opened = performance.now();
  stopSmoke();
  clearTimeout(morseTimer);
  remember(true);
  threshold.classList.add('opening');
  const timer = window.setTimeout(finish, (calm.matches ? 0.4 : AIRLOCK.end) * 1000);
  const stops = calm.matches ? [] : [playAirlock(AIRLOCK), vent(steam, AIRLOCK.breaks, AIRLOCK.end)];
  stopOpening = () => {
    clearTimeout(timer);
    for (const stop of stops) stop();
    stopOpening = () => {};
  };
}

function finish(): void {
  clearThreshold();
  document.querySelector<HTMLElement>('#top-title')?.focus({ preventScroll: true });
}

async function seal(): Promise<void> {
  for (const picture of threshold.querySelectorAll<HTMLImageElement>('img[data-src]')) picture.src = picture.dataset.src!;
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
