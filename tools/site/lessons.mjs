// OrthoSG lessons: one reusable lesson for each supported topic, and a ten-minute tutor view with a clean print copy,
// all from the same records (content/site/registry.json topics, viva/cards.js, the public literature view).
// It never writes clinical wording of its own: every clinical sentence is copied from an approved viva card or guide,
// and a step without an approved source is left out. Used by tools/site/build.mjs.
import { shellHeader, shellFooter, SHELL_ASSETS } from "./shell.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// What each lab page itself says about its images, shown beside the step (never a claim that it is a child's film).
const LAB_NOTE = {
  "/lab/draw-the-line/": "Simulated film made from real adult bone shapes, not a child's radiograph.",
  "/lab/scfe-pinning/": "Simulated views of real adult bone shapes, not radiographs.",
};
export const LIMITS = "Educational use only. Practice scores do not establish clinical competence. Verify clinically important claims with primary sources, local guidance and supervision.";

// The steps a topic supports, in lesson order. Missing steps are omitted, never filled in.
export function lessonOf(t, { atlasBy, cards, papers }) {
  const card = t.viva_card ? cards.find((c) => c.slug === t.viva_card && c.approved) : null;
  if (!card) return null;
  const steps = [];
  const film = (t.atlas ?? []).map((s) => atlasBy[s]).find(Boolean);
  if (film) steps.push({ kind: "Film", label: film.title, href: film.href, note: "Look at the film and decide what you see before you read the explanation." });
  if (t.lab) steps.push({ kind: "Measure", label: t.lab.startsWith("/lab/draw-the-line/") ? "Draw the line yourself" : "Rehearse pinning in situ", href: t.lab,
    note: [LAB_NOTE[Object.keys(LAB_NOTE).find((k) => t.lab.startsWith(k))], "Works with touch, a mouse or the keyboard."].filter(Boolean).join(" ") });
  if (steps.length === 0) return null;
  steps.push({ kind: "Viva", label: card.title, href: `/viva?card=${encodeURIComponent(card.slug)}`,
    note: card.guide?.approved ? "Answer aloud first. The answer guide stays hidden until you ask for it." : "Answer aloud first, then check yourself against the card's reading list. This card has no answer guide yet." });
  const re = t.papers ? new RegExp(t.papers, "i") : null;
  const paper = re ? papers.find((p) => re.test(p.full) || re.test(p.title)) : null;
  const refs = (card.references ?? []).filter((r) => r.url || r.doi);
  if (paper || refs.length) {
    const lead = refs.find((r) => r.kind === "landmark") ?? refs[0];
    steps.push(paper
      ? { kind: "Source", label: paper.cited ? `Read the ${paper.year} paper: ${paper.title}` : `Weigh the ${paper.year} ${String(paper.design).toLowerCase()}: ${paper.title}`, href: paper.href,
          note: paper.cited ? "Citation only: its summary is withheld until a clinician approves the exact wording. Open the full text from the citation." : "Read the limitations before the finding." }
      : { kind: "Source", label: lead.label, href: lead.url ?? `https://doi.org/${lead.doi}`, note: "From the approved viva card's reading list." });
  }
  return { id: t.id, title: t.title, card, steps, refs, paper };
}

const page = ({ title, desc, canonical, body, file, robots = "" }) => `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
${robots}<meta property="og:type" content="website">
<meta property="og:site_name" content="OrthoSG">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="https://www.orthosg.org/og.png">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${SHELL_ASSETS.join("\n")}
<link rel="stylesheet" href="/lesson/lesson.css">
<script src="/lesson/lesson.js" defer></script>
</head>
<body>
<a class="osg-skip" href="#main">Skip to content</a>
${shellHeader("/atlas")}
<main id="main" class="ls">
${body}
</main>
${shellFooter}
</body>
</html>
`;

export function renderLesson(L, SITE) {
  const steps = [...L.steps, { kind: "Review", label: "Add this viva to My weak spots", href: `/lab/weak-spots/?w=${encodeURIComponent("viva:" + L.card.slug)}`, note: "Optional spaced retrieval: it asks you this viva again after a gap. Nothing is kept unless you switch keeping on there." }];
  const body = `<section class="ls-head">
  <p class="kicker">Lesson · ${steps.length} steps</p>
  <h1>${esc(L.title)}</h1>
  <p class="ls-lede">One film, one measurement, one viva and the source behind it. Each step opens the page that teaches it.</p>
  <p class="ls-progress" data-ls-progress aria-live="polite">Progress is kept in this tab only and clears when you close it.</p>
  <div class="ls-bar" aria-hidden="true"><span data-ls-bar></span></div>
  <p class="ls-next"><a class="btn" data-ls-next href="${esc(steps[0].href)}">Start: ${esc(steps[0].kind.toLowerCase())}</a></p>
</section>
<ol class="ls-steps" data-ls="${esc(L.id)}">
${steps.map((s, i) => `  <li class="ls-step" data-step="${i}">
    <p class="ls-k">${i + 1} ${esc(s.kind)}</p>
    <h2><a href="${esc(s.href)}">${esc(s.label)}</a></h2>
    <p class="ls-note">${esc(s.note)}</p>
    <button type="button" class="ls-done" data-done="${i}" aria-pressed="false" hidden>Mark as done</button>
  </li>`).join("\n")}
</ol>
<section class="ls-finish" aria-labelledby="fin-h">
  <h2 id="fin-h">When you have finished</h2>
  <fieldset class="ls-self" hidden data-ls-self>
    <legend>Two separate questions, for you only (kept in this tab, never sent)</legend>
    <p>${L.card.guide?.approved ? "Against the answer guide, how many viva points did you cover?" : "Checked against the card's reading list, how much of your answer held up?"} <span role="group" aria-label="Points covered"><button type="button" data-q="right" data-v="most">Most</button><button type="button" data-q="right" data-v="some">Some</button><button type="button" data-q="right" data-v="few">Few</button></span></p>
    <p>How sure did you feel while answering? <span role="group" aria-label="How sure"><button type="button" data-q="sure" data-v="sure">Sure</button><button type="button" data-q="sure" data-v="unsure">Unsure</button><button type="button" data-q="sure" data-v="guessing">Guessing</button></span></p>
    <p class="ls-src" data-ls-self-out aria-live="polite"></p>
  </fieldset>
  <p>${esc(LIMITS)}</p>
  <p>Viva card: ${esc(L.card.title)}. Approved for publication by Ashik, ${esc(L.card.approved_on ?? "")}.</p>
  <p class="ls-actions"><a href="/atlas#pathway-${esc(L.id)}">Back to the topic</a> <button type="button" class="link" data-ls-reset hidden>Repeat the lesson</button> <a href="/lesson/${esc(L.id)}/tutor/">Tutor view and print copy</a></p>
</section>`;
  return page({ title: `${L.title}: lesson · OrthoSG`, desc: `A short lesson on ${L.title.toLowerCase()}: film, ${L.steps.some((s) => s.kind === "Measure") ? "measurement, " : ""}viva and source.`, canonical: `${SITE}/lesson/${L.id}/`, body });
}

export function renderTutor(L, SITE) {
  const qs = L.card.questions.slice(0, 3).map((q, i) => ({ ...q, id: q.id ?? `q${i + 1}` }));
  const guide = L.card.guide?.approved ? L.card.guide.prompts : null;
  const refsFor = (q) => L.refs.filter((r) => (r.for ?? []).includes(q.id));
  const body = `<section class="ls-head">
  <p class="kicker">Tutor view · ten minutes</p>
  <h1>${esc(L.title)}</h1>
  <p class="ls-lede">A plan for a ten-minute teaching slot, built from the approved viva card. Answers stay folded until you open them.</p>
  <p class="ls-actions"><button type="button" class="btn" data-print hidden>Print this page</button> <a href="/lesson/${esc(L.id)}/">Learner link (no answers, no progress)</a></p>
  <p class="ls-share">Share with learners: <code>${esc(SITE)}/lesson/${esc(L.id)}/</code></p>
</section>
<section class="ls-plan" aria-labelledby="plan-h">
  <h2 id="plan-h">The ten minutes</h2>
  <ol class="ls-time">
${L.steps.filter((s) => s.kind !== "Viva" && s.kind !== "Source").map((s) => `    <li><b>${esc(s.kind)}</b> <a href="${esc(s.href)}">${esc(s.label)}</a></li>`).join("\n")}
    <li><b>Viva</b> three prompts from the card, below</li>
    <li><b>Evidence</b> one source, below</li>
  </ol>
</section>
<section aria-labelledby="obj-h">
  <h2 id="obj-h">Learning objective</h2>
  <p>${esc(L.card.exam_angle)}</p>
  <p class="ls-src">From the approved viva card, ${esc(L.card.title)}.</p>
</section>
<section aria-labelledby="case-h">
  <h2 id="case-h">The case (fictional)</h2>
  <p>${esc(L.card.stem)}</p>
</section>
<section aria-labelledby="q-h">
  <h2 id="q-h">Three prompts</h2>
  <ol class="ls-q">
${qs.map((q) => `    <li><p>${esc(q.prompt)}</p>
${guide?.[q.id] ? `      <details class="ls-ans"><summary>Show the approved answer guide</summary><p><b>Pass:</b> ${esc(guide[q.id].pass)}</p>${guide[q.id].higher ? `<p><b>Higher:</b> ${esc(guide[q.id].higher)}</p>` : ""}</details>` : `      <p class="ls-src">No approved answer guide for this prompt yet, so none is shown.</p>`}
${refsFor(q).length ? `      <details class="ls-ans"><summary>Evidence linked to this prompt</summary><ul>${refsFor(q).map((r) => `<li><a href="${esc(r.url ?? `https://doi.org/${r.doi}`)}" rel="noopener noreferrer">${esc(r.label)}</a>${r.support ? `<br>${esc(r.support)}` : ""}</li>`).join("")}</ul></details>` : ""}
    </li>`).join("\n")}
  </ol>
  ${L.card.safety_trap ? `<details class="ls-ans"><summary>The safety trap on this card</summary><p>${esc(L.card.safety_trap)}</p></details>` : ""}
</section>
<section aria-labelledby="ev-h">
  <h2 id="ev-h">Evidence discussion</h2>
  ${L.paper ? `<p><a href="${esc(L.paper.href)}">${esc(L.paper.full.replace(/\.$/, ""))}</a> (${esc(L.paper.year)}). ${L.paper.cited ? "Citation only: the digest summary is withheld until a clinician approves its exact wording, so discuss it from the full text." : ""}</p>` : ""}
  <p>Ask: what was the design, who was studied, and what can it not tell us? Then: would this change what you do on call, and why not?</p>
</section>
<section class="ls-finish" aria-labelledby="lim-h">
  <h2 id="lim-h">Limits</h2>
  <p>${esc(LIMITS)}</p>
  <p>Card approval: approved for publication by Ashik, ${esc(L.card.approved_on ?? "")}.</p>
</section>`;
  return page({ title: `${L.title}: tutor view · OrthoSG`, desc: `Ten-minute tutor plan and print copy for ${L.title.toLowerCase()}, from the approved viva card.`, canonical: `${SITE}/lesson/${L.id}/tutor/`, body,
});
}
