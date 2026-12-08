# Try your own workshop request

From this checkout, with Node 24, give the room a request of your own. Each invocation creates a fresh fictional workshop in memory and submits the request through its authenticated interpretation endpoint. A pending proposal includes the source passage, its version, the proposed operation and a budget preview. The final block shows the accepted workshop after interpretation. Closing the command discards that disposable room.

```sh
npm run review:request -- 'Set the planned workshop expense to $681.25.'
```

The original workshop has 40 places, including eight free places, and $25 paid tickets. For this example the pending expense is 68,125 cents, the modeled surplus is 11,875 cents and the accepted expense is still 65,000 cents. The receipt distinguishes a deterministic reading from a model attempt. To try an existing source, pass `--source access-note` or `--source cost-note`. To add your own fictional source, pass `--note 'Text of the source.'`.

The command identifies its interpreter revision in every result. On a checkout that includes the research candidate, use `--revision 23`, `--revision 23.1` or `--revision 23.2` to select it explicitly. This option is rejected on older checkouts. The revision applies only to this invocation.

## Six requests you can change

These sentences exercise each editable field in the default workshop. Each produced one pending edit with zero model attempts. You can substitute your own price, cost, count, title or dropdown choices. The receipt shows the proposed operation and the accepted configuration.

| Workshop setting | Request |
| --- | --- |
| Paid ticket | Set the ticket price to $31.47. |
| Planned cost | Set the planned workshop expense to $681.25. |
| Capacity | Set the workshop capacity to 46. |
| Free allocation | Reserve 11 free places. |
| Public title | Rename the workshop to “Ink and Paper”. |
| Registration question | Add an optional dropdown to registration. Use ID finish, label Finish, and options Matte, Satin, Gloss in that order. |

These are examples of the bounded command language. Arbitrary wording is measured separately in the [natural-language evaluation](../eval/source-intent-300/REPRODUCTION.md).

The title regression can be replayed offline. The test supplies the same proposed title to two real rooms: one says the doors still open at five, the other says the naming decision is still open. Only the first room saves the pending rename.

```sh
node --test tests/server-title-uncertainty-subject.test.ts
```

[Compare the three actual replies](../eval/interpreter-followup-23-3/second-vs-first.json)

## Run an inference-dependent request locally

The first example requires only the repository and Node. For a request that needs inference, run your own llama.cpp server with a local GGUF file. The archived model reproduction instructions identify the Qwen model, expected files and runtime configuration. [Model reproduction](../eval/interpreter-resolution-300/REPRODUCE.md)

```sh
llama-server -m "$MODEL_SHARD_1" --alias qwen2.5-7b-instruct-q4_k_m \
  --ctx-size 4096 --parallel 1 --host 127.0.0.1 --port 18819 --no-webui --offline
```

In a second terminal, send one request.

```sh
npm run review:request -- --local-model-port 18819 \
  'Some attendees cannot afford a ticket. Could we hold 10 free places for them?'
```

The client connects to literal `127.0.0.1` on the supplied port, checks the single advertised model alias, and reserves each physical attempt. It uses the same bounded input construction and output validation as the room. A missing model produces an explicit unavailable result when inference is needed. The command has no hosted inference path, credentials or approval command. A local endpoint controls its reported model name. The alias alone cannot verify its weights. Use fictional text and a llama.cpp service you control.

Run the regression and transport checks with `node --test tests/server-reviewer-request.test.ts`. The transport test uses a labeled HTTP test double and consumes no model quota.

## Two requests on revision 23

The rehearsal used interpreter commit `51650f2aadfe65e4b37491a0e8294b447f3f93bc`. Each of the two requests opened a new workshop. Both retained accepted revision 1.

| Request | Observed result | Physical model attempts |
| --- | --- | ---: |
| Set the planned expense from a new note quoting $698.47 | The room recorded the organizer’s pending edit, cited the note and request, and previewed a $101.53 surplus. The accepted expense stayed $650. | 0 |
| Ask for 13 free places so neighbors could attend | Local Qwen’s reply lacked a complete edit tuple. Validation recorded an error draft with no operations. The accepted allocation stayed at 8. | 1 |

The second request used 574 input and 13 output tokens over 2,537 ms on the rehearsal machine. The room acknowledged the recorded error with HTTP 200 and the CLI exited with status 1. Both attempts are included. These two observations show how to inspect an outcome and its consequences. They do not estimate general accuracy. [Exact requests and resulting receipts](evidence/reviewer-request-23.json)

## Recheck the 13-place request

On the research checkout, select `--revision 23.1` to recheck the second request above. Its bounded allocation reader recognizes the contributor’s requested room-wide total, records the exact request clause, and returns a pending change from 8 to 13. The modeled workshop surplus becomes $25 in preview. The accepted workshop still has eight free places. This specific wording can be checked without a model.

```sh
npm run review:request -- --revision 23.1 \
  'Several of our neighbors want to attend but cannot afford a ticket. Could the workshop have 13 free places in total so they can join us?'
```

The narrowly phrased regression and numerical substitutions passed. A separately frozen no-model check showed zero gains on seven additional requests that needed a change. [Supplemental 20-request check](../eval/allocation-requests-20/README.md)

## One price, two destinations

Run the standalone request from revision 23.2 of this checkout.

```sh
npm run review:request -- --revision 23.2 \
  'Please make every new paid stool-weaving registration $48 even. The demonstrator’s stool is on loan.'
```

The room saves a pending 4,800-cent ticket price with the contributor’s original sentence as evidence. Its budget preview has an $886 surplus. The accepted ticket price stays at $25 until the organizer approves the change. In the two-editor regression, a request to charge $48 for one attendee’s booking keeps the standing price intact. The examples differ in who should receive the price. [HTTP and SQLite checks](../tests/server-workshop-scope-room.test.ts) · [Unfamiliar requests](../eval/source-intent-300/RESULTS.md)

## Try a signed-off registration question

Use Node 24 in this research checkout. The command creates a new workshop and submits the contributor’s request with version one of a note. You can change the key, label, or choices and inspect the resulting operation.

```sh
npm run review:request -- --revision 23.4.1 \
  --note 'Optional dropdown “Paper finish”, ID sheet_surface, options Smooth and Textured, in that order.' \
  'Use the question exactly as written on Reviewer note as a new optional select on the workshop signup form.'
```

The room records a pending optional field with key `sheet_surface`, the two ordered choices, and the literal quote. The accepted workshop stays on revision one. This specific request needs zero model calls. In the independent 40-request check, the same reader returned zero exact drafts on 20 differently worded valid requests with the model disabled. [All 40 paired outcomes](../eval/named-dropdown-40/README.md) · [Original dropdown correction](../eval/named-dropdown-20/retrospective-23-4-1/README.md)
