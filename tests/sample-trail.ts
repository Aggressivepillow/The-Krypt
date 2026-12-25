/** A made-up trail for the tests. The real one is a private setting and shares nothing with it. */
const SQUARE = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAAAAADhZOFXAAAAEElEQVR4nGP8zwABTAwUMQBJQQEPeWDz+AAAAABJRU5ErkJggg==';

export const sample = {
  season: 'sample',
  until: '2999-04-01',
  riddles: {
    '/': { as: 'comment', text: 'sample riddle one' },
    '/ranks/': { as: 'meta', text: 'sample riddle two' },
    '/lore/': { as: 'attribute', text: 'sample riddle three' },
  },
  // A white square of 8 by 8.
  marks: { 'hall-computer': { x: 4, y: 4, png: SQUARE }, 'hall-phone': { x: 4, y: 4, png: SQUARE } },
  doors: [
    { title: 'First sample', say: ['Sample text one.'], comment: 'sample comment', hint: 'Sample hint.', later: 'Sample second hint.', near: [{ answers: ['sample almost'], say: 'Sample close.' }], answers: ['Sample One', 'uno'] },
    { title: 'Second sample', say: ['Sample text two.'], header: { name: 'X-Sample', value: 'sample header' }, answers: ['two'], sound: ['f0', '0f', '00'] },
    {
      title: 'Third sample', say: ['Sample text three.'], cookie: { name: 'knox-sample', value: 'sample.cookie' }, answers: ['three'],
      image: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    },
  ],
  routes: {
    side: { offer: 'Sample side way', words: ['sample turn'], doors: [{ title: 'Side sample', say: ['Side text.'], answers: ['sideways'] }] },
  },
  footnote: 'sample footnote',
  rooms: { attic: { title: 'Sample room', say: ['Line one.', 'Line two.'], comment: 'room comment' } },
  robots: 'User-agent: *\nDisallow: /knox/attic/\n',
  end: { title: 'Sample end', say: ['You are through.'] },
};
const pack = (trail: object) => Buffer.from(JSON.stringify(trail)).toString('base64');
export const TRAIL = pack(sample);
export const TRAIL_EXTRAS = JSON.stringify({ season: 'sample', doors: { 2: { near: [{ answers: ['twoish'], say: 'Added close.' }] } } });
/** The next set of puzzles. Its day has passed, so the vault announces nothing. */
export const NEXT_TRAIL = pack({ ...sample, season: 'next sample', until: '2020-01-01' });
