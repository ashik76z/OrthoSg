// Key takeaway block for Atlas pages, from content/site/takeaways.json.
// Adds no clinical wording: each entry must be a whole sentence that already stands in the page's own text
// (the text the approval register hashes), so the build stops if a page changes and its takeaway does not.
const plain = (h) => h.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&rsquo;|&#39;/g, "'").replace(/\s+/g, " ").trim();
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

export function takeaway(slug, sentences, html, fail) {
  if (!Array.isArray(sentences) || sentences.length < 2 || sentences.length > 3) fail(`takeaways.json: ${slug} needs two or three sentences`);
  const own = html.replace(/<!-- site:([a-z-]+):start[^>]*-->[\s\S]*?<!-- site:\1:end -->/g, "");
  const main = (own.match(/<main[\s\S]*?<\/main>/) ?? [""])[0].replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, " ");
  // block by block, so a sentence cannot be stitched together across two paragraphs
  const blocks = main.split(/<\/?(?:p|li|h[1-6]|dt|dd|div|ul|ol|figcaption|summary|section|article)\b[^>]*>/).map((b) => plain(b.replace(/<[^>]+>/g, "")));
  for (const s of sentences) {
    if (!/^[A-Z].*\.$/.test(s)) fail(`takeaways.json: ${slug}: not a whole sentence: "${s}"`);
    const found = blocks.some((b) => { const i = b.indexOf(s); return i === 0 || (i > 0 && /[.?!:]\s$/.test(b.slice(0, i))); });
    if (!found) fail(`takeaways.json: ${slug}: this sentence is not in the page's own text: "${s}"`);
  }
  return `    <aside class="tk" aria-labelledby="tk-h">
      <p class="tk-h" id="tk-h">Key takeaway</p>
      <p>${sentences.map(esc).join(" ")}</p>
    </aside>`;
}
