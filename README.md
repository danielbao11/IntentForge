# IntentForge

IntentForge is an independent prototype for changing an AI-assisted app together. Two edits can each work alone and still break a team agreement. See what breaks, trace it to the original requests, and choose what the app will do.

**[Watch the two-minute film](https://intentforge.danielb292749.workers.dev/demo.html)** · [Try the interactive example](https://intentforge.danielb292749.workers.dev/tour) · [Explore the engineering](https://intentforge.danielb292749.workers.dev/under-the-hood)

The workshop team agreed to cover costs if every place fills. Maya wants more free places. Leo needs a larger venue budget. **Either edit leaves $50 to spare. Together they leave the workshop $50 short.**

<picture>
  <source media="(max-width: 600px)" srcset="docs/design/review/visual-identity/readme-forecast-phone.png">
  <img src="docs/design/review/visual-identity/readme-forecast.png" alt="Forecast at full capacity. The original plan has $150 to spare. Either request leaves $50. Together, $700 in ticket sales against $750 in costs leaves a $50 shortfall.">
</picture>

Try any example without an account. The two requests are prepared. The app calculates their consequences and saves the organizer’s approved choice. The film also follows an answered form question and a second booking session that changes the evidence under review. [Follow Maya’s clarification](https://intentforge.danielb292749.workers.dev/tour?view=requests#clarification) · [Compare both requests](https://intentforge.danielb292749.workers.dev/tour?view=comparison) · [Add a form field, save an answer and restore the form](https://intentforge.danielb292749.workers.dev/form-evolution)

## How it works

1. **Keep the request.** Each contributor’s proposal retains the original words, author, starting revision and cited source version. The team can question or revise a proposal before accepting it. [How the server records a proposal](server/commands.ts#L132-L157)
2. **Check the combination.** The TypeScript checker previews each edit alone and both together against the team’s accepted rules. The explanation shows the changed fields, governing decision and calculation. [Consistency engine](packages/semantic-engine/index.ts) · [Portable example](eval/counterexamples/flagship.json)
3. **Apply the reviewed decision.** The organizer approves the exact edits and evidence. The server checks permissions and current records again, then writes the application and decision together in one SQLite transaction. Earlier quotes and answers stay with their registrations. [Room commands](server/commands.ts) · [Approval design](docs/adr/002-exact-review.md)

**What if someone books during review?** Keeping both requests and raising future tickets from $25 to $27 would leave $6 to spare. If four people book at $25 first, their quotes stand. Projected sales fall to $748 against $750 in costs, and the same proposal is now $2 short. The server refuses the old approval. In the frozen study it rejected all 8 approvals whose booking evidence had changed. [Run the organizer and automated booking desk side by side](https://intentforge.danielb292749.workers.dev/collaboration) · [Four-booking fixture](eval/counterexamples/four-older-quotes.json)

## Reproduce the result

From a checkout with Node 24, these commands run without installing dependencies, adding credentials or calling a model.

```sh
npm run replay
npm run replay -- eval/counterexamples/four-older-quotes.json
npm run experiment
```

Of 506 synthetic inputs, **138 pairs** changed different fields and passed individually. Both checkers enforced the same structural safeguards. The structural baseline accepted all 138 pairs. Adding the accepted-rule check **blocked all 65 joint violations and accepted all 73 valid combinations**, as judged by an independent oracle. This measures rule enforcement in the workshop domain. Conflict frequency on real teams remains unmeasured. [Methods and exclusions](eval/experiment/REPORT.md) · [Reproduction harness](eval/experiment/reproduce.mjs) · [Oracle](eval/oracle.mjs)

The prototype supports one workshop app with bounded edits to places, prices, costs and registration fields. Its natural-language interpreter is experimental. In a separate local-model study, the released interpreter produced an exact edit with the correct source for 11 of 180 valid synthetic requests. The guided example runs without inference. [Completed hosted comparison](eval/experiment/LANGUAGE-RESULTS-2026-12-06.md) · [Language results, missed requests and archived replies](docs/ENGINEERING_NOTES.md#research-archive)

## Run and inspect the app

- [Local setup and test commands](docs/ENGINEERING_NOTES.md#run-the-full-application) · [Architecture and design decisions](docs/ENGINEERING_NOTES.md#how-a-request-becomes-a-revision)
- [Guided browser tests](tests/browser-first-use.mjs) · [Two sessions and an obsolete approval](tests/browser-collaboration-showcase.mjs) · [Form change and restoration](tests/browser-form-evolution.mjs) · [Room permissions, retries and concurrency tests](tests/server-authority.test.ts) · [Worker replay and recovery tests](tests/worker-runtime.mjs)
- [v1.1.4 engineering evaluation (PDF)](https://intentforge.danielb292749.workers.dev/evaluation.pdf) · [Research results and release decisions](eval/RELEASE.md) · [Operating limits and prior work](docs/ENGINEERING_NOTES.md#operating-limits-and-prior-work) · [Visual review and screenshots](docs/design/review/visual-identity/README.md)

## Contributions and license

Daniel Bao set the product direction and constraints. AI assistance contributed substantially to implementation, tests, evaluation, documentation, and release preparation. [Engineering log](docs/ENGINEERING_LOG.md) · [MIT license](LICENSE) · [Font licenses](web/public/licenses/)
