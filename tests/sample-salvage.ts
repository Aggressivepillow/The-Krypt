/** A made-up hunt for the tests. The real one is a private setting and shares nothing with it. */
export const sample = {
  season: 'sample',
  title: 'Sample salvage',
  say: ['Sample salvage text.'],
  koffers: [
    { name: 'First lost', say: ['Look in the file.'], answers: ['Red Sample'], found: 'First one is back.', file: 'sample.log', hint: 'Sample hint.' },
    { name: 'Second lost', say: ['Look at the drawing.'], answers: ['blue'], found: 'Second one is back.', file: 'sample.svg' },
  ],
  files: {
    'sample.log': { body: '<b>not markup</b>', header: { name: 'X-Sample', value: 'sample header' } },
    'sample.svg': { body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><script>alert(1)</script></svg>' },
  },
  end: { title: 'All sampled', say: ['Sample reward.'] },
};
export const SALVAGE = Buffer.from(JSON.stringify(sample)).toString('base64');
