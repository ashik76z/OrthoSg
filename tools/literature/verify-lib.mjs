// Pure parts of the PubMed check, so they can be tested with synthetic records (release.test.mjs).
import { hasInterpretation, noticesFrom } from "./quarantine.mjs";
export const decode = (s) => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, "&");
export const norm = (s) => decode(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const one = (xml, re) => { const m = xml.match(re); return m ? decode(m[1]).trim() : null; };
const UNITS = ["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
// "Twenty-seven hips" in an abstract counts as 27.
const wordsToDigits = (s) => s.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[-\s](one|two|three|four|five|six|seven|eight|nine))?\b|\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/gi,
  (m, t, u, w) => String(t ? TENS[t.toLowerCase()] + (u ? UNITS.indexOf(u.toLowerCase()) : 0) : UNITS.indexOf(w.toLowerCase())));
const numbers = (s) => (String(s).replace(/(\d),(\d{3})/g, "$1$2").match(/\d+(?:\.\d+)?/g) ?? []).filter((n) => !/^(19|20)\d\d$/.test(n));

export function parse(xml) {
  const pmid = one(xml, /<PMID[^>]*>(\d+)<\/PMID>/);
  const title = one(xml, /<ArticleTitle[^>]*>([\s\S]*?)<\/ArticleTitle>/);
  const journal = one(xml, /<ISOAbbreviation>([\s\S]*?)<\/ISOAbbreviation>/);
  const doi = one(xml, /<ArticleId IdType="doi">([^<]+)<\/ArticleId>/) ?? one(xml, /<ELocationID EIdType="doi"[^>]*>([^<]+)<\/ELocationID>/);
  const ent = xml.match(/<PubMedPubDate PubStatus="entrez">\s*<Year>(\d{4})<\/Year>\s*<Month>(\d{1,2})<\/Month>\s*<Day>(\d{1,2})<\/Day>/);
  const entrez = ent ? `${ent[1]}-${ent[2].padStart(2, "0")}-${ent[3].padStart(2, "0")}` : null;
  const abstract = [...xml.matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g)].map((m) => decode(m[1])).join(" ");
  // publication types and comment links: retractions, corrections and expressions of concern become notices
  const types = [...xml.matchAll(/<PublicationType[^>]*>([^<]+)<\/PublicationType>/g)].map((m) => decode(m[1]).trim());
  const links = [...xml.matchAll(/<CommentsCorrections[^>]*RefType="([^"]+)"/g)].map((m) => ({ type: m[1] }));
  return { pmid, title, journal, doi, entrez, abstract, notices: noticesFrom({ types, links }) };
}

const ROMAN = { I: "I", II: "II", III: "III", IV: "IV", V: "V" };

// Every problem with one article against its PubMed record. Citation checks always; wording checks only when there is wording.
export function checkArticle(a, p, am) {
  const out = [];
  if (!p) return ["not found in PubMed"];
  if (!p.doi || p.doi.toLowerCase() !== a.doi.toLowerCase()) out.push(`DOI ${a.doi} does not match PubMed (${p.doi})`);
  if (norm(p.title ?? "") !== norm(a.title)) out.push(`title does not match PubMed: "${p.title}"`);
  if (p.journal !== a.journal_abbrev) out.push(`journal ${a.journal_abbrev} does not match PubMed (${p.journal})`);
  if (!p.entrez || p.entrez < am.window_from || p.entrez > am.window_to) out.push(`Entrez date ${p.entrez} outside window ${am.window_from} to ${am.window_to}`);
  if (!p.abstract) out.push("PubMed record has no abstract");
  if (!hasInterpretation(a)) return out;
  if (a.loe_source === "journal" && !new RegExp(`level\\s*(of\\s*evidence)?\\s*[:\\-–]?\\s*${ROMAN[a.level_of_evidence] ?? "@@"}\\b`, "i").test(p.abstract) && !new RegExp(`LEVEL OF EVIDENCE[^.]*?\\b${ROMAN[a.level_of_evidence] ?? "@@"}\\b`, "i").test(p.abstract))
    out.push(`level ${a.level_of_evidence} marked "as stated by the journal" but not found in the abstract`);
  const absNums = new Set(numbers(wordsToDigits(p.abstract)).flatMap((n) => [n, String(+n)]));
  const fields = { sample_size: a.sample_size, takeaway: a.monday_clinic_takeaway, home_meta: a.home_meta, home_finding: a.home_finding, ...Object.fromEntries(Object.entries(a.pico ?? {}).map(([k, v]) => [`pico.${k}`, v])), limitations: (a.key_limitations ?? []).join(" ") };
  for (const [k, v] of Object.entries(fields)) {
    const missing = numbers(v ?? "").filter((n) => !absNums.has(n) && !absNums.has(String(+n)));
    if (missing.length) out.push(`${k} contains ${missing.join(", ")}, not found in the abstract`);
  }
  return out;
}
