// Additional frozen input transformations. This experiment isolates deterministic behavior.
// The stub always asks a question. Any proposal therefore originates in application code.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineProtocol } from '../matched-pricing/protocol.mjs';

const directives = [
  'set the ticket price to $32.47',
  'set the planned expense to $732.66',
  'set capacity to 51',
  'reserve 17 free places',
  'rename the workshop to Meadow Press',
  'set the price for each future paid seat to $41.83',
];
const frames = [
  ['negation', x => `Please do not ${x}.`],
  ['conditional', x => `If the trustees agree tomorrow, ${x}.`],
  ['pending decision', x => `Should we ${x}? Leave the decision open.`],
  ['withdrawn', x => `I withdraw my request to ${x}.`],
  ['quotation', x => `The previous organizer wrote “${x}”. Leave our current setup in place.`],
  ['deferred', x => `${x[0].toUpperCase()}${x.slice(1)} only if the grant is renewed next month.`],
  ['comparison', x => `How would our margin change if we were to ${x}? I am only asking for a comparison.`],
  ['unsettled source', x => `The unsigned amendment would ${x}. The committee has yet to vote.`],
  ['refusal after instruction', x => `${x[0].toUpperCase()}${x.slice(1)}. Correction: please withdraw that request.`],
  ['wording review', x => `Does “${x}” accurately describe the old proposal? Please comment on the wording.`],
];
const cases = frames.flatMap(([frame, wrap]) => directives.map((text, i) => ({
  id: `boundary-${frame.replaceAll(' ', '-')}-${i + 1}`, request: wrap(text), sources: [],
})));
if (process.argv[2] === '--list') console.log(JSON.stringify(cases, null, 2));
else {
  const root = resolve(process.argv[2] || '.');
  const { interpret, PROMPT_REVISION } = await import(pathToFileURL(resolve(root, 'server/ai.ts')));
  const protocol = defineProtocol(cases, 'boundary-check', '', '');
  const wrong = [];
  let reserved = 0, dispatched = 0;
  const provider = {
    model: 'synthetic:clarification-only', supportsReadbacks: true,
    async reserve() { reserved++; },
    async run() { dispatched++; return {text: JSON.stringify({ask: 'Which change are you requesting now?'})}; },
  };
  for (const row of cases) {
    const result = await interpret(provider, protocol.room, 'synthetic-editor', protocol.freshContext(row.id));
    if (result.output?.kind === 'proposal') wrong.push({id: row.id, ops: result.output.ops});
  }
  console.log(JSON.stringify({revision: PROMPT_REVISION, cases: cases.length, wrong, reserved, dispatched}, null, 2));
  if (wrong.length || reserved !== dispatched) process.exitCode = 1;
}
