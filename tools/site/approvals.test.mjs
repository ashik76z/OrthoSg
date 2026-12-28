// node --test tools/site/approvals.test.mjs : the clinical approval register and its publishing gate
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { audit, load, revision, statusLine, contentOf } from "./approvals.mjs";

const { register, rd, needed } = load();
const PAGE = '<main><p class="a">Clinical text</p></main><script>answer=1</script>';
const files = (page) => (p) => { if (p !== "x.html") throw new Error(p); return page; };
const item = (over = {}) => ({ id: "lab-x", title: "X", route: "/lab/x/", kind: "files", files: [], page: "x.html", status: "approved", approver: "A", approved_on: "2026-12-16", review_by: "2027-12-31", evidence: "note", ...over });
const reg = (i) => ({ approver: "A", items: [i] });
const good = item(); good.hash = revision(good, files(PAGE));

test("the committed register is complete and matches the pages", () => assert.deepEqual(audit(register, { rd, needed }), []));
test("a complete, current approval passes the release gate", () => assert.deepEqual(audit(reg(good), { rd: files(PAGE), needed: ["lab-x"], release: true }), []));
test("a missing record fails", () => assert.match(audit(reg(good), { rd: files(PAGE), needed: ["lab-x", "lab-y"] }).join(), /lab-y: no approval record/));
test("changed clinical wording or answers make an approval stale; a class name does not", () => {
  for (const page of [PAGE.replace("Clinical", "Other"), PAGE.replace("answer=1", "answer=2")]) assert.match(audit(reg(good), { rd: files(page) }).join(), /stale approval/);
  assert.deepEqual(audit(reg(good), { rd: files(PAGE.replace('class="a"', 'class="b"')) }), []);
});
test("an approval needs the named approver, a date, evidence and a hash", () => {
  for (const [over, re] of [[{ approver: "B" }, /approver/], [{ approved_on: undefined }, /approved_on/], [{ evidence: "" }, /evidence/], [{ hash: undefined }, /hash/], [{ review_by: undefined }, /review_by missing/], [{ review_by: "2026-12-16" }, /after approved_on/]])
    assert.match(audit(reg({ ...good, ...over }), { rd: files(PAGE) }).join(), re);
});
test("pending passes the build check but fails the release gate; withheld passes both", () => {
  const p = item({ status: "pending", approver: undefined, approved_on: undefined, evidence: undefined, reason: "r" });
  assert.deepEqual(audit(reg(p), { rd: files(PAGE) }), []);
  assert.match(audit(reg(p), { rd: files(PAGE), release: true }).join(), /still pending/);
  assert.deepEqual(audit(reg({ ...p, status: "withheld" }), { rd: files(PAGE), release: true }), []);
  assert.match(audit(reg({ ...p, approved_on: "2026-12-16" }), { rd: files(PAGE) }).join(), /cannot carry/);
});
test("each page shows exactly its own record, and only approved items name an approver", () => {
  for (const i of register.items) {
    const page = rd(i.kind === "calc" ? "calc/index.html" : i.page);
    assert.ok(page.includes(statusLine(i, rd)), i.id);
    if (i.status !== "approved") assert.doesNotMatch(statusLine(i, rd), /Approved for publication/);
    assert.ok(contentOf(i, rd).length > 200, i.id);
  }
});
// ---- withdrawn wording (audit items 01 and 03) stays withdrawn everywhere ----
test("the unconditional SCFE positioning and age-only DDH instructions are gone from every copy", () => {
  for (const f of ["calc/index.html", "calc/calc.js", "calc/rules.js", "site-data.js", "viva/cards.js", "games/ortho-connections.html"])
    assert.doesNotMatch(rd(f), /(always )?get a frog/i, f);
  // owner's choice of 25 Dec 2026: no lateral-view advice in the games either
  for (const f of ["games/ortho-connections.html", "games/night-float.html"]) assert.doesNotMatch(rd(f), /frog-leg (lateral )?(for a stable|if stable)|cross-table lateral for an unstable/i, f);
  for (const f of ["viva/cards.js", "site-data.js"]) assert.doesNotMatch(rd(f), /ultrasound comes first|under six months, ultrasound/i, f);
});

test("every approved page states its review date, and /shell.js marks it overdue only after that day in Singapore", () => {
  for (const i of register.items.filter((x) => x.status === "approved" && x.kind !== "literature")) assert.ok(statusLine(i, rd).includes(`data-review-by="${i.review_by}"`), i.id);
  const src = (rd("shell.js").match(/window\.OSG_REVIEW = ([\s\S]*?\n\}\)\(\));/) ?? [])[1];
  const { overdue } = new Function(`return ${src}`)();
  assert.equal(overdue("2027-12-31", Date.parse("2027-12-31T15:59:59Z")), false);
  assert.equal(overdue("2027-12-31", Date.parse("2027-12-31T16:00:00Z")), true);
});
