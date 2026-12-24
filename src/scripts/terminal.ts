import { hitSquad, job, knox, koffers, joinText, ladder, ladders, motto, roles, tome, voidwalker, whispers, type Role } from '../data/krypt';
import { answerExtra } from './extras';

const form = document.querySelector<HTMLFormElement>('#terminal')!;
const input = document.querySelector<HTMLInputElement>('#command')!;
const output = document.querySelector<HTMLElement>('#output')!;

type Line = string | { name: string; text: string };
const history: string[] = [];
let recalled = 0;

const describe = (role: Role): Line[] => [
  { name: role.name, text: `${role.does}.` },
  role.detail,
  ...(role.positions ? [`Positions: ${role.positions.join(', ')}.`] : []),
];

const commands: Record<string, () => Line[]> = {
  help: () => [
    { name: 'koffers', text: 'what we move' },
    { name: 'job', text: 'how a job runs' },
    { name: 'roles', text: 'who we are. Type a role to read about it' },
    { name: 'ranks', text: 'how far you can climb' },
    { name: 'tome', text: 'the rules' },
    { name: 'lore', text: 'the stories we tell' },
    { name: 'join', text: 'membership' },
    { name: 'enlist', text: 'sign in' },
    { name: 'clear', text: 'empty this screen' },
    { name: 'seal', text: 'close the doors behind you' },
    'Not everything is listed.',
  ],
  koffers: () => koffers.map(({ name, text }) => ({ name, text })),
  job: () => job.map(({ who, step }) => ({ name: who, text: step })),
  roles: () => [...roles, hitSquad].map((r) => ({ name: r.name, text: r.does })),
  ranks: () => [
    ladder.text,
    ...ladders.map(({ id, ranks }) => ({ name: [...roles, hitSquad].find((r) => r.id === id)!.name, text: `${ranks.map((rank) => rank.name).join(', ')}.` })),
    { name: voidwalker.name, text: 'above them all.' },
    'Type a rank to read about it.',
  ],
  tome: () => tome.map(({ name, text }) => ({ name, text })),
  join: () => [joinText, 'Type enlist to go and sign in.'],
  seek: () => ['And ye shall find. There was a light before the doors opened. Did you read it?'],
  knox: () => knox,
};

for (const [word, lines] of Object.entries(whispers)) commands[word] = () => lines;
for (const { id, name, line } of [...ladders.flatMap((l) => l.ranks), voidwalker]) commands[id] = () => [{ name, text: line }];
for (const role of [...roles, hitSquad]) commands[role.id] = () => describe(role);

const aliases: Record<string, string> = {
  '?': 'help', 'sudo su': 'sudo', 'self-destruct': 'self destruct', o2: 'oxygen', quantum: 'jump', lights: 'blackout', 'lights on': 'power', 'crack spare.koffer': 'crack', rank: 'ranks', ladder: 'ranks', stories: 'lore', story: 'lore', koffer: 'koffers', rules: 'tome', guide: 'tome', membership: 'join', login: 'enlist', 'sign in': 'enlist',
  runners: 'runner', courier: 'runner', brokers: 'broker', seekers: 'seeker', client: 'seeker',
  harvesters: 'harvester', hackers: 'harvester', explorers: 'harvester', agents: 'harvester',
  ambassadors: 'ambassador', recruiter: 'ambassador', hitsquad: 'hit-squad', 'hit squad': 'hit-squad',
};

// Everything typed is written with textContent, so it can never become markup.
// Without a typed word, the terminal speaks by itself.
function print(typed: string | null, lines: Line[]): void {
  const entry = document.createElement('div');
  if (typed !== null) {
    const echo = document.createElement('p');
    echo.className = 'echo';
    echo.textContent = typed;
    entry.append(echo);
  }
  for (const line of lines) {
    const p = document.createElement('p');
    if (typeof line === 'string') p.textContent = line;
    else {
      const name = document.createElement('b');
      name.textContent = line.name;
      p.append(name, ` ${line.text}`);
    }
    entry.append(p);
  }
  output.append(entry);
  while (output.children.length > 30) output.firstElementChild!.remove();
  // A long answer is read from its first line.
  output.scrollTop = entry.offsetTop - output.offsetTop;
}

function run(raw: string): void {
  const typed = raw.trim().slice(0, 80);
  if (!typed) return;
  history.push(typed);
  recalled = history.length;
  const word = typed.toLowerCase().replace(/\s+/g, ' ');
  const name = Object.hasOwn(aliases, word) ? aliases[word]! : word;
  const extra = answerExtra(name, (lines) => print(null, lines));
  if (extra) print(typed, extra);
  else if (name === 'clear') output.replaceChildren();
  else if (name === 'seal') document.dispatchEvent(new Event('krypt:seal'));
  else if (name === 'enlist') location.assign('/enlist/');
  else if (name === 'lore') location.assign('/lore/');
  else if (name === 'descend') location.assign('/knox/');
  else if (name === 'salvage') location.assign('/salvage/');
  else if (Object.hasOwn(commands, name)) print(typed, commands[name]!());
  else print(typed, [`${motto} But that is not one we answer. Try help.`]);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  run(input.value);
  input.value = '';
});
input.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  event.preventDefault();
  recalled = Math.min(history.length, Math.max(0, recalled + (event.key === 'ArrowUp' ? -1 : 1)));
  input.value = history[recalled] ?? '';
});
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-run]')) {
  button.addEventListener('click', () => run(button.dataset.run!));
}
