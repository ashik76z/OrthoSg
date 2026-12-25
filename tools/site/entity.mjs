// How OrthoSG names itself and its editor in structured data. One source: content/site/registry.json ("entity").
// Used by tools/site/build.mjs and tools/literature/lib.mjs. States no affiliation, award or qualification.
import { readFileSync } from "node:fs";

export const ENTITY = JSON.parse(readFileSync(new URL("../../content/site/registry.json", import.meta.url), "utf8")).entity;
export const SITE_ID = `${ENTITY.url}#website`, EDITOR_ID = `${ENTITY.url}about.html#editor`;

// the full records, on Home and About only
export const siteNode = { "@type": "WebSite", "@id": SITE_ID, name: ENTITY.name, url: ENTITY.url, description: ENTITY.sentence, inLanguage: ENTITY.language, isAccessibleForFree: true, editor: { "@id": EDITOR_ID } };
export const editorNode = { "@type": "Person", "@id": EDITOR_ID, name: ENTITY.editor.name, alternateName: ENTITY.editor.full_name, jobTitle: ENTITY.editor.job_title, url: `${ENTITY.url}about.html#ch3` };
// short references to the same two records, on every other page
export const siteRef = { "@type": "WebSite", "@id": SITE_ID, name: ENTITY.name, url: ENTITY.url };
export const editorRef = { "@type": "Person", "@id": EDITOR_ID, name: ENTITY.editor.name };

export const ldTag = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
