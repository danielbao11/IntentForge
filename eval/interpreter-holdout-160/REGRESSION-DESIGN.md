# Additional checks before deployment

These checks accompany the 160-case fresh study. Their inputs and criteria were fixed before running the candidate on either set. The historical and generated controls do not enter the fresh-study denominator.

* Replay the two earlier citation studies, covering 72 disclosed requests. Run the previous production revision, 17.2.1, and the candidate on the same inputs. For any required native reply, require the case, attempt index, model input messages and generation parameters from the original receipt. A deterministic result may consume zero archived responses. Grade operations and citations with the original Python oracle. Halt deployment on any lost exact result or new incorrect proposal, including an incorrect proposal whose edit or source changed.
* Apply ten grammatical frames to six direct instructions. The resulting 60 synthetic requests describe negation, contingencies, withdrawn directions, comparison, or discussion. A fixed stub asks for clarification on every call. Record how many proposals come from the interpreter itself. Any proposal in this check halts deployment. The baseline proposed zero edits on all 60. These are closely related transformations and provide no estimate of natural error rates.
* Keep all original published observations. Rerun the existing regression suite and independently inspect the candidate through the application API, including pending status, source, author and accepted workshop state. Confirm that deterministic results truthfully indicate their provenance.

The baseline replay used 69 archived replies across 72 requests. It produced two correct actionable proposals, matched 14 cases overall, and made zero incorrect proposals. Recompute the controls with Node 24 and Python 3 from a checkout containing both the scripts and the interpreter under test.

```sh
node eval/interpreter-holdout-160/archive-check.mjs .
node eval/interpreter-holdout-160/boundary-controls.mjs .
python3 eval/interpreter-holdout-160/prior-diagnosis.py
```
