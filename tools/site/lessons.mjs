// OrthoSG lessons: one reusable lesson for each supported topic, and a ten-minute tutor view with a clean print copy,
// all from the same records (content/site/registry.json topics, viva/cards.js).
// It never writes clinical wording of its own: every clinical sentence is copied from an approved viva card or guide,
// and a step without an approved source is left out. Used by tools/site/build.mjs.
import { shellHeader, shellFooter, SHELL_ASSETS, EXT } from "./shell.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// What each lab page itself says about its images, shown beside the step (never a claim that it is a child's film).
const LAB_NOTE = {
  "/lab/draw-the-line/": "Simulated film made from real adult bone shapes, not a child's radiograph.",
};
export const LIMITS = "Educational use only. Practice scores do not establish clinical competence. Verify clinically important claims with primary sources, local guidance and supervision.";

// The steps a topic supports, in lesson order. Missing steps are omitted, never filled in.
export function lessonOf(t, { cards }) {
  const card = t.viva_card ? cards.find((c) => c.slug === t.viva_card && c.approved) : null;
  if (!card) return null;
  const steps = [];
  if (t.lab) steps.push({ kind: "Measure", label: "Draw the line yourself", href: t.lab,
    note: [LAB_NOTE[Object.keys(LAB_NOTE).find((k) => t.lab.startsWith(k))], "Works with touch, a mouse or the keyboard."].filter(Boolean).join(" ") });
  if (steps.length === 0) return null;
  steps.push({ kind: "Viva", label: card.title, href: `/viva?card=${encodeURIComponent(card.slug)}`,
    note: card.guide?.approved ? "Answer aloud first. The answer guide stays hidden until you ask for it." : "Answer aloud first, then check yourself against the card's reading list. This card has no answer guide yet." });
  const paper = t.source ?? null; // one named paper, as a citation only
  const refs = (card.references ?? []).filter((r) => r.url || r.doi);
  if (paper || refs.length) {
    const lead = refs.find((r) => r.kind === "landmark") ?? refs[0];
    steps.push(paper
      ? { kind: "Source", label: `Read the ${paper.year} paper: ${paper.title}`, href: paper.href,
          note: "Citation only, on PubMed: OrthoSG has no summary of this paper. Open the full text from the citation." }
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
<script src="/_vercel/insights/script.js" defer></script>
</head>
<body>
<a class="osg-skip" href="#main">Skip to content</a>
${shellHeader(null)}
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
  <p class="ls-lede">One measurement, one viva and the source behind it. Each step opens the page that teaches it.</p>
  <p class="ls-progress" data-ls-progress aria-live="polite">Progress is kept in this tab only and clears when you close it.</p>
  <div class="ls-bar" aria-hidden="true"><span data-ls-bar></span></div>
  <p class="ls-next"><a class="btn" data-ls-next href="${esc(steps[0].href)}">Start: ${esc(steps[0].kind.toLowerCase())}</a></p>
</section>
<ol class="ls-steps" data-ls="${esc(L.id)}">
${steps.map((s, i) => `  <li class="ls-step" data-step="${i}">
    <p class="ls-k">${i + 1} ${esc(s.kind)}</p>
    <h2><a href="${esc(s.href)}"${EXT(s.href)}>${esc(s.label)}</a></h2>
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
  <p class="ls-actions"><button type="button" class="link" data-ls-reset hidden>Repeat the lesson</button> <a href="/lesson/${esc(L.id)}/tutor/">Faculty sign-in for tutor view</a></p>
</section>`;
  return page({ title: `${L.title}: lesson · OrthoSG`, desc: `A short lesson on ${L.title.toLowerCase()}: measurement, viva and source.`, canonical: `${SITE}/lesson/${L.id}/`, body });
}

// Legacy tutor URLs are now an answer-free sign-in pointer. The protected server renders the faculty sheet.
export function renderTutor(L, SITE) {
  const body = `<section class="ls-head">
  <p class="kicker">Restricted teaching area</p>
  <h1>Faculty sign-in</h1>
  <p class="ls-lede">Tutor plans and print copies require an approved faculty account.</p>
  <p><a class="btn" href="/faculty?card=${esc(L.card.slug)}">Sign in to faculty view</a></p>
  <p><a href="/lesson/${esc(L.id)}/">Return to the public learner lesson</a></p>
</section>`;
  return page({ title: "Faculty sign-in · OrthoSG", desc: "Restricted faculty teaching area.", canonical: `${SITE}/lesson/${L.id}/tutor/`, body, robots: '<meta name="robots" content="noindex, nofollow">\n' });
}
