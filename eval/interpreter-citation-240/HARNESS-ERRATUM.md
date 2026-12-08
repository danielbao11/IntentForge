# Pre-collection correction to the 240-case replay harness

The source-lock smoke test attempted to import `worker/` as a JavaScript module. Node 24 reported `ERR_UNSUPPORTED_DIR_IMPORT` before the runner could start. The collector had made zero model calls, allocated zero model reservations and recorded zero case outcomes. The prior identity remains inspectable at commit `033755eb7d84259e2302861062a9a8522eafaa1b`.

The corrected import selects the tagged baseline’s `worker/model-input.ts` for the existing `bindingInput` and `checkBindingInput` functions, as in both previous studies. The archive still includes the Worker directory. The case manifest, source code of both interpreter candidates, score, threshold, case order, and allocation remain as registered. The identity stores both the updated runner hash and the original pre-measurement identity hash. The two engine snapshots and preparation of all 480 scheduled slots were checked before physical collection.
