# IntentForge 23.1 workshop walkthrough

[**Play or download the 93-second research recording**](https://raw.githubusercontent.com/danielbao11/IntentForge/refs/heads/research/source-first/docs/visual-qa/source-review/recording/workshop-23.1.mp4) · [MP4 in this checkout](workshop-23.1.mp4) · [English captions](workshop.vtt)

[![The workshop shows a $50 shortfall from 28 paid places at $25 and a $750 expense.](combined-preview.png)](https://raw.githubusercontent.com/danielbao11/IntentForge/refs/heads/research/source-first/docs/visual-qa/source-review/recording/workshop-23.1.mp4)

This is a recording of the local research UI with the opt-in **23.1 interpreter** selected. The workshop and contributors are fictional. Maya and Leo’s seeded requests are curated. The browser performed real review, approval, application and registration actions against an in-memory SQLite room. The film made zero inference requests. Revision 23.1 was withheld from the public Worker. [Research evaluation and release decision](../../../../eval/source-intent-240/RESULTS.md)

| Time | What happens |
| --- | --- |
| 0:00–0:26 | Read the original budget rule, Maya’s access request and clarification, and Leo’s separate expense request. |
| 0:26–0:50 | Compare the two individual $50 surpluses. With both requests selected, 28 paid places at $25 yield $700 against the $750 expense. Inspect the witness and alternatives. |
| 0:50–1:13 | Review a $27 ticket, record the rationale for changing the earlier decision, approve the exact terms, and accept revision 2 with a modeled $6 surplus. |
| 1:13–1:27 | Register one fictional attendee. The record retains its $27 quote and its creation revision. |
| 1:27–1:33 | In the separate interactive proof sheet, model four earlier $25 tickets. The projected revenue falls to $748, and the browser exports a witness for the $2 shortfall. |

The H.264 video is 1,440 × 994, with 15 English captions also burned into the picture and no audio track. Chromium played all 93 seconds and decoded six distinct sampled frames after seeks. The verification records the saved room values, media hashes, frame checks and playback measurements. [Measured manifest](manifest.json)

## Reproduce the local capture

From the root of a full checkout of this research branch, use Node 24, npm, Playwright Chromium and FFmpeg with H.264 encoding. The following commands export the public base into a temporary directory and select revision 23.1 for its local room. The browser uses fictional data and connects only to loopback.

```sh
capture_tools="$PWD/docs/visual-qa/source-review/recording"
capture_stage="$(mktemp -d)"
git archive 355bdb38c43109dd647cbc596158588b99aaf293 | tar -x -C "$capture_stage"
cd "$capture_stage"
git apply "$capture_tools/local-23.1.patch"
npm ci
npx playwright install chromium
npm run build
node "$capture_tools/record.mjs" "$capture_stage/recorded"
```

The new MP4 and VTT appear in the `recorded` directory. Timing, room IDs and evidence digests vary across runs. The saved hashes identify the particular recording linked above.
