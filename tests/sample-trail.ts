/** A made-up trail for the tests. The real one is a private setting and shares nothing with it. */
export const sample = {
  doors: [
    { title: 'First sample', say: ['Sample text one.'], comment: 'sample comment', hint: 'Sample hint.', answers: ['Sample One', 'uno'] },
    { title: 'Second sample', say: ['Sample text two.'], header: { name: 'X-Sample', value: 'sample header' }, answers: ['two'] },
    {
      title: 'Third sample', say: ['Sample text three.'], cookie: { name: 'knox-sample', value: 'sample.cookie' }, answers: ['three'],
      image: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    },
  ],
  rooms: { attic: { title: 'Sample room', say: ['Line one.', 'Line two.'], comment: 'room comment' } },
  robots: 'User-agent: *\nDisallow: /knox/attic/\n',
  end: { title: 'Sample end', say: ['You are through.'] },
};
export const TRAIL = Buffer.from(JSON.stringify(sample)).toString('base64');
