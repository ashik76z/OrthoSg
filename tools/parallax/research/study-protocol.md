# PARALLAX study pack (draft, synthetic only)

Draft for discussion. No recruitment, no real data collection and no approvals have been sought. Nothing here claims
that PARALLAX improves competence or performance. Items marked [CONFIRM] need the owner's decision; [Local policy
check required] needs the relevant committee.

## 1. Question
Does time-matched interactive 3D manipulation of synthetic models (PARALLAX) lead to better interpretation of
unfamiliar authentic two-view films four weeks later than the same time spent with static views of the same synthetic
cases?

## 2. Design
Two-arm, parallel, individually randomised, assessor-blinded trial with a baseline test and a four-week delayed test.
- **Interactive arm:** PARALLAX lesson, Change one thing and practice, for a fixed time [CONFIRM: minutes].
- **Static arm:** the same seven case families as fixed image pairs at the same views, with the same written
  explanations, for the same time. Same prompts and confidence scale; no turning, scrubbing or measuring.
- **Time matching:** a fixed session length for both arms; time on task logged by the session facilitator on paper
  (the tool records nothing).
- **Randomisation:** computer-generated, stratified by training level (student, resident) [CONFIRM], concealed until
  allocation; allocation list held by someone outside the teaching team.

## 3. Participants
Medical students and orthopaedic residents who consent. Exclusions: anyone who helped write the cases or test
films. Sample size: [CONFIRM] after choosing the smallest difference worth detecting on the delayed test and an
estimate of its spread; no figures are assumed here.

## 4. Materials and disjointness
- **Training:** PARALLAX's synthetic case families only (records listed by id and revision hash).
- **Baseline and delayed tests:** authentic two-view films, each independently reviewed for diagnosis and teaching
  use, with documented rights to use. Different films at baseline and at four weeks.
- **Disjoint families:** no test film, crop, tracing or derived image may share a case family, source patient,
  source image or derived asset with any training item. Keep a register: film id, source, rights, family id, reviewer,
  hash of every derived file; check training and test registers for overlap before the study and after any edit.

## 5. Outcomes
- **Primary:** accuracy on the four-week delayed test (proportion of items answered correctly).
- **Secondary:** confidence calibration (agreement between stated confidence and accuracy); appropriate use of
  "I can't tell from this view" on items where one view cannot decide; immediate post-session test; time per item.
- **Marking:** answer keys set by the independent reviewers before the study; no new marking scheme is invented here.

## 6. Independent clinical review
At least two reviewers who did not write the cases agree each test item's answer and that each film shows what the
item claims; disagreements go to a third reviewer. Approval applies to the exact film and wording reviewed.

## 7. Approvals, rights and privacy
Ethics review or waiver [Local policy check required]; data protection review for any personal data
[Local policy check required]; written rights for every authentic film. Collect only study ID, arm, training level
and answers; no names on answer sheets; store keys separately. PARALLAX itself stores and sends nothing.

## 8. Missing data
Report numbers lost at each step by arm. Primary analysis on all randomised participants with a delayed test;
sensitivity analysis with multiple imputation under a stated missing-at-random assumption [CONFIRM].

## 9. Analysis
Mixed-effects logistic regression of item correctness on arm, adjusted for baseline score and training level, with
random effects for participant and item. Report effect sizes with 95% confidence intervals, not only p-values.
Calibration: compare arms on a pre-specified calibration measure [CONFIRM]. Pre-register the plan before data
collection.

## 10. Rehearsal with synthetic data
`synthetic-dictionary.csv` lists the variables. Any rehearsal dataset must be generated, labelled SYNTHETIC in every
file name and column header, and deleted before real data exist.

Reuse: Paper
