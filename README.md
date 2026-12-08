# IntentForge

Two people ask AI to change the same app. Each change makes sense on its own. Together, they can break a decision the team already made.

IntentForge lets the team see that conflict before either change goes live. It shows whose requests are involved, explains the consequence, and lets a person choose what to change.

**[Try the interactive demo](https://intentforge.danielb292749.workers.dev/tour)** · No account needed.

## A decision you can try

A workshop team agreed that ticket sales should cover costs if every place fills. Maya wants more free places. Leo has a higher venue bill. Each request leaves **$50 to spare** on its own. Together they leave the workshop **$50 short**.

You play the organizer. Compare the two requests, choose whether to change the ticket price, costs, or number of free places, then approve your choice. You can use the revised registration app and inspect its records. Maya and Leo’s requests are curated examples. The walkthrough uses the real room, checker, and approval process.

![The guided comparison shows both requests side by side and explains why they leave a $50 shortfall when combined.](docs/design/review/first-use/compare-1280.png)

## Explore on your own

- **Work with another person.** Open the full workspace and use **Share room** to invite an editor. Submit your own proposals, discuss them, and review them together. [Open the workspace](https://intentforge.danielb292749.workers.dev/workspace)
- **Change the numbers.** Try a $27 ticket with four places already booked at $25. The original quotes still count, so a projected $6 surplus becomes a $2 shortfall. [Try the calculator](https://intentforge.danielb292749.workers.dev/guided.html)
- **Watch the earlier workspace.** The captioned 93-second recording shows the full review and registration workflow in v1.1.2. [Watch the earlier recording](https://intentforge.danielb292749.workers.dev/demo.html#recording)

## How it works

Each proposal keeps its author, request, source, and starting version. A TypeScript checker applies the proposed edits together in a preview and evaluates the team’s accepted rules. Approval covers the exact edits and the records used to check them. If a booking changes the calculation, the room asks for review again. Acceptance writes the revised app and its decision in one SQLite transaction. [Consistency engine](packages/semantic-engine/) · [Room authority](server/) · [Design decisions](docs/adr/)

The prototype supports one workshop application and a bounded set of edits. Open-ended interpretation is experimental. On 180 valid requests from one synthetic study, the released interpreter produced 11 exact proposals with the required source. The guided demo requires no model calls. [Language results and limitations](docs/ENGINEERING_NOTES.md#reproduce-the-result)

## Reproduce the result

From a checkout with Node 24, the following commands require no credentials or package installation.

```sh
npm run replay
npm run replay -- eval/counterexamples/four-older-quotes.json
npm run experiment
```

Across 506 synthetic inputs, 138 pairs of changes worked individually and touched different fields. Of those pairs, 65 broke a shared rule when combined. The structural baseline accepted all 65. The full checker blocked all 65, and both accepted the other 73. These cases test the mechanism. The frequency of such conflicts on real teams is unmeasured. [Experiment and independent oracle](eval/experiment/REPORT.md) · [Release evaluation](eval/RELEASE.md) · [Evaluation PDF](https://intentforge.danielb292749.workers.dev/evaluation.pdf)

To run the whole app locally, use Node 24, run the following, then open the [local introduction](http://127.0.0.1:8787/).

```sh
npm ci
npm run build
npm start
```

[Tests and setup](docs/ENGINEERING_NOTES.md#run-the-full-application) · [Engineering and research notes](docs/ENGINEERING_NOTES.md) · [Earlier research and related work](docs/ENGINEERING_NOTES.md#operating-limits-and-prior-work) · [Requirements and test coverage](docs/TRACEABILITY.md)

## Contributions and license

Daniel Bao set the product direction and constraints. AI assistance contributed substantially to implementation, tests, evaluation, documentation, and release preparation. [Engineering log](docs/ENGINEERING_LOG.md) · [Experiment methods](eval/experiment/REPORT.md)

Original project code is available under the [MIT license](LICENSE). Bundled fonts retain their [own licenses](web/public/licenses/).
