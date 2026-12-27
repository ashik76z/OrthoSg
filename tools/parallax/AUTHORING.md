# Writing a PARALLAX case (worked example)

The example is `tools/parallax/examples/authoring-example.json`, a draft called "Depth seen at an angle". It
validates, but it is never published while its review state is `draft`.

## 1. Start from the question
Decide which hidden change you want the learner to reason about and which view hides it. Here: a depth change seen
first at 30°, where it shows at half size (d sin 30°), so the learner must judge whether a small shift is enough.

## 2. Fill in the record

| Field | Example | Notes |
|---|---|---|
| `format`, `id`, `revision` | `parallax-case/1`, `depth-at-an-angle`, `1` | Raise `revision` on every edit after review |
| `model` | `schematic-elbow` `1.0.0` | Must match the engine |
| `start` | `{ "view": 30, "mode": "projection" }` | The view the learner sees first |
| `question.kind` | `toward` | One of `toward`, `sideways`, `shorter`, `bent-toward`, `difference` |
| `question.choices` | A, B, Neither, I can't tell | "I can't tell" is required in every case |
| `variants` | `v1` B depth 0.5; `reversed` B depth −0.5; `removed` none | Pairs for repeats and fresh pairs; no answers stored |
| `next_views` | 0, 60, 90 | Offered next views; not the start view |
| `judgement` | four choices, one `changes: true` | "What would change your judgement?" |
| `measure` | `dx` between `upper end centre` and `lower block centre` on the changed model | Drawing precision task |
| `explain.lost`, `explain.found` | templates with `{d}`, `{theta}`, `{shift}` | Filled from the geometry at the learner's view |
| `branches` | text for each verdict | `correct`, `wrong`, `warranted-uncertainty`, `unsupported-guess`, `unwarranted-uncertainty` |
| `prompts` | student, resident, three examiner prompts | Examiner prompts are revealed one at a time |
| `discussion` | examiner notes | Hidden until the examiner opens them |
| `evidence`, `rights` | geometry only; `patient_data: "none"` | Never invent citations |
| `review` | `state: "draft"` | See the states in README.md |

## 3. Check it

```text
node tools/parallax/validate.mjs tools/parallax/examples/authoring-example.json
```

The validator prints, for every pair, the answer derived from the transforms, whether the start view can decide it,
the most telling next view, and the SHA-256 of this revision. It refuses missing "I can't tell", unknown variables,
poses that touch or leave the image, two changed segments, free-text inputs, clinical content marked only
"geometry-checked", and "approved" without the exact hash.

## 4. Publish
Copy the record into `content/parallax/cases/`, set `review.state` to `geometry-checked` (schematic, non-clinical
only), run `node tools/parallax/build.mjs`, then `node --test tools/parallax/*.test.mjs`. Anything clinical goes to
`clinical-review-needed` and waits for the owner's approval of the exact hash.

Reuse: SOP
