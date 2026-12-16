// OrthoSG Research Studio — reporting-guideline and methods-resource registry.
// status 'verified' = current version, citation and link checked against an authoritative source on the date given.
// status 'check' = established resource not re-checked in this release: the page labels it "Verify before citing"
// and links to an EQUATOR search rather than a hand-typed URL.
// Following a reporting checklist improves completeness of reporting; it does not make a study methodologically sound.

export const CHECKED_ON = '16 Dec 2026';
const doi = (d) => `https://doi.org/${d}`;
const eq = (q) => `https://www.equator-network.org/?s=${encodeURIComponent(q)}`;

export const TYPES = {
  report: 'Reporting guideline', protocol: 'Protocol guideline', rob: 'Risk-of-bias or appraisal tool',
  certainty: 'Evidence certainty framework', handbook: 'Methods guidance', measure: 'Measurement framework', innovation: 'Innovation framework'
};

export const GUIDELINES = [
  { id: 'prisma2020', acr: 'PRISMA 2020', type: 'report', for: 'Systematic reviews', version: '2020 (27 items, with abstract checklist)', status: 'verified', link: doi('10.1136/bmj.n71'), cite: 'Page MJ et al. BMJ 2021;372:n71' },
  { id: 'prismac', acr: 'PRISMA-C 2026', type: 'report', for: 'Systematic reviews of interventions in children and adolescents (extension of PRISMA 2020)', version: '2026', status: 'verified', link: doi('10.1136/bmj-2025-088561'), cite: 'Baba A et al. BMJ 2026;393:e088561', note: 'Directly relevant to paediatric orthopaedic reviews, including mixed child–adult populations.' },
  { id: 'prismap', acr: 'PRISMA-P', type: 'protocol', for: 'Systematic review protocols', version: '2015', status: 'check', link: eq('PRISMA-P') },
  { id: 'prismascr', acr: 'PRISMA-ScR', type: 'report', for: 'Scoping reviews', version: '2018', status: 'check', link: eq('PRISMA-ScR') },
  { id: 'prismas', acr: 'PRISMA-S', type: 'report', for: 'Reporting literature searches', version: '2021', status: 'check', link: eq('PRISMA-S') },
  { id: 'prior', acr: 'PRIOR', type: 'report', for: 'Overviews of reviews (umbrella reviews)', version: '2022', status: 'check', link: eq('PRIOR overviews of reviews') },
  { id: 'strobe', acr: 'STROBE', type: 'report', for: 'Cohort, case–control and cross-sectional studies', version: '2007 (current); extensions include STROBE-Equity 2025 and STROBE EPIC 2026', status: 'verified', link: 'https://resources.equator-network.org/reporting-guidelines/strobe/strobe-checklist.html', cite: 'von Elm E et al. 2007; EQUATOR resources page' },
  { id: 'strobeepic', acr: 'STROBE EPIC', type: 'report', for: 'Prevalence and incidence studies (extension of STROBE)', version: '2026', status: 'verified', link: eq('STROBE EPIC'), cite: 'Murthy S et al. Ann Intern Med, 21 Jul 2026', note: 'DOI not confirmed in this release; locate via EQUATOR.' },
  { id: 'record', acr: 'RECORD', type: 'report', for: 'Studies using routinely collected health data (extension of STROBE)', version: '2015', status: 'check', link: eq('RECORD') },
  { id: 'consort2025', acr: 'CONSORT 2025', type: 'report', for: 'Randomised trials', version: '2025 (30 items; replaces CONSORT 2010)', status: 'verified', link: doi('10.1136/bmj-2024-081123'), cite: 'Hopewell S et al. BMJ 2025;389:e081123' },
  { id: 'spirit2025', acr: 'SPIRIT 2025', type: 'protocol', for: 'Randomised trial protocols', version: '2025 (34 items; replaces SPIRIT 2013)', status: 'verified', link: doi('10.1136/bmj-2024-081477'), cite: 'Chan A-W et al. BMJ 2025;389:e081477' },
  { id: 'consortpilot', acr: 'CONSORT pilot and feasibility extension', type: 'report', for: 'Randomised pilot and feasibility trials', version: '2016 (check for alignment with CONSORT 2025)', status: 'check', link: eq('CONSORT pilot feasibility') },
  { id: 'stard', acr: 'STARD', type: 'report', for: 'Diagnostic accuracy studies', version: '2015', status: 'check', link: eq('STARD') },
  { id: 'care', acr: 'CARE', type: 'report', for: 'Case reports', version: '2013 (current checklist)', status: 'verified', link: 'https://www.equator-network.org/reporting-guidelines/care/', cite: 'Gagnier JJ et al. 2013; EQUATOR' },
  { id: 'process', acr: 'PROCESS 2023', type: 'report', for: 'Surgical case series', version: '2023', status: 'verified', link: doi('10.1097/JS9.0000000000000940'), cite: 'Mathew G et al. Int J Surg 2023;109:3760–3769' },
  { id: 'squire', acr: 'SQUIRE 2.0', type: 'report', for: 'Quality improvement reports', version: '2.0 (2015); an update is in development', status: 'verified', link: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5256233', cite: 'Ogrinc G et al. BMJ Qual Saf 2016' },
  { id: 'coreq', acr: 'COREQ', type: 'report', for: 'Interview and focus group studies', version: '2007', status: 'check', link: eq('COREQ') },
  { id: 'srqr', acr: 'SRQR', type: 'report', for: 'Qualitative research', version: '2014', status: 'check', link: eq('SRQR') },
  { id: 'cross', acr: 'CROSS', type: 'report', for: 'Survey studies', version: '2021', status: 'check', link: eq('CROSS survey') },
  { id: 'cherries', acr: 'CHERRIES', type: 'report', for: 'Internet e-surveys', version: '2004', status: 'verified', link: doi('10.2196/jmir.6.3.e34'), cite: 'Eysenbach G. J Med Internet Res 2004;6:e34' },
  { id: 'grras', acr: 'GRRAS', type: 'report', for: 'Reliability and agreement studies', version: '2011', status: 'check', link: eq('GRRAS') },
  { id: 'tripodai', acr: 'TRIPOD+AI', type: 'report', for: 'Prediction model studies (regression or machine learning)', version: '2024 (supersedes TRIPOD 2015)', status: 'verified', link: doi('10.1136/bmj-2023-078378'), cite: 'Collins GS et al. BMJ 2024;385:e078378' },
  { id: 'tripodllm', acr: 'TRIPOD-LLM', type: 'report', for: 'Studies using large language models', version: '2025 (living guideline)', status: 'verified', link: doi('10.1038/s41591-024-03425-5'), cite: 'Gallifant J et al. Nat Med 2025;31:60–69' },
  { id: 'chart', acr: 'CHART', type: 'report', for: 'Chatbot health advice studies', version: '2025', status: 'verified', link: doi('10.1136/bmjmed-2025-001632'), cite: 'CHART Collaborative. BMJ Med 2025;4:e001632' },
  { id: 'decideai', acr: 'DECIDE-AI', type: 'report', for: 'Early-stage clinical evaluation of AI decision support', version: '2022', status: 'check', link: eq('DECIDE-AI') },
  { id: 'consortai', acr: 'CONSORT-AI', type: 'report', for: 'Trials of AI interventions', version: '2020 (check alignment with CONSORT 2025)', status: 'check', link: eq('CONSORT-AI') },
  { id: 'spiritai', acr: 'SPIRIT-AI', type: 'protocol', for: 'Trial protocols for AI interventions', version: '2020 (check alignment with SPIRIT 2025)', status: 'check', link: eq('SPIRIT-AI') },
  { id: 'cheers', acr: 'CHEERS 2022', type: 'report', for: 'Health economic evaluations', version: '2022', status: 'check', link: eq('CHEERS 2022') },
  { id: 'accord', acr: 'ACCORD', type: 'report', for: 'Consensus methods including Delphi', version: '2024', status: 'verified', link: doi('10.1371/journal.pmed.1004326'), cite: 'Gattrell WT et al. PLoS Med 2024;21:e1004326' },
  { id: 'biblio', acr: 'BIBLIO', type: 'report', for: 'Bibliometric reviews', version: '2023 (described by its authors as preliminary)', status: 'verified', link: doi('10.1186/s13643-023-02410-2'), cite: 'Montazeri A et al. Syst Rev 2023;12:239' },
  { id: 'gramms', acr: 'GRAMMS', type: 'report', for: 'Mixed-methods studies', version: '2008', status: 'check', link: eq('GRAMMS mixed methods') },
  { id: 'cochrane', acr: 'Cochrane Handbook', type: 'handbook', for: 'Systematic reviews of interventions', version: 'Version 6.5 (2024)', status: 'verified', link: 'https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current', cite: 'Higgins JPT, Thomas J, eds.' },
  { id: 'jbi', acr: 'JBI Manual for Evidence Synthesis', type: 'handbook', for: 'Scoping and other review types', version: 'Check current edition', status: 'check', link: 'https://jbi.global/' },
  { id: 'grade', acr: 'GRADE', type: 'certainty', for: 'Certainty of evidence and strength of recommendations', version: 'Ongoing guidance series', status: 'check', link: 'https://www.gradeworkinggroup.org/' },
  { id: 'rob2', acr: 'RoB 2', type: 'rob', for: 'Randomised trials', version: '2019', status: 'check', link: eq('RoB 2') },
  { id: 'robins', acr: 'ROBINS-I V2', type: 'rob', for: 'Non-randomised studies of interventions', version: 'Version 2 (released 2025)', status: 'verified', link: 'https://www.cochrane.org/events/version-2-robins-i-tool', cite: 'Cochrane Methods Support Unit, 2025' },
  { id: 'quadas3', acr: 'QUADAS-3', type: 'rob', for: 'Diagnostic test accuracy studies', version: '2026 (replaces QUADAS-2)', status: 'verified', link: doi('10.7326/ANNALS-25-02104'), cite: 'Whiting PF et al. Ann Intern Med 2026;179:548–555' },
  { id: 'amstar2', acr: 'AMSTAR 2', type: 'rob', for: 'Appraising systematic reviews', version: '2017', status: 'check', link: eq('AMSTAR 2') },
  { id: 'cosmin', acr: 'COSMIN', type: 'measure', for: 'Measurement properties of outcome instruments', version: 'Check current tools and guidance', status: 'check', link: 'https://www.cosmin.nl/' },
  { id: 'ideal', acr: 'IDEAL', type: 'innovation', for: 'Stages of surgical innovation', version: 'Check current framework publications', status: 'check', link: 'https://www.ideal-collaboration.net/' }
];

// What each layer of "standards" is for, so learners stop conflating them.
export const DISTINCTIONS = [
  ['Study methodology', 'How the study is designed and conducted (for example, a cohort with a defined time zero).', 'Methods textbooks; Cochrane Handbook; your supervisor and statistician'],
  ['Reporting guideline', 'What a report must describe so readers can judge it. Completeness, not quality.', 'EQUATOR Network'],
  ['Risk-of-bias tool', 'Structured judgement of how far a study’s design and conduct could distort its result.', 'RoB 2, ROBINS-I V2, QUADAS-3'],
  ['Evidence certainty framework', 'How confident we can be in a body of evidence for an outcome.', 'GRADE'],
  ['Registration', 'Public record of a protocol before results are known (for example, trials or reviews).', 'Trial registries; review registries'],
  ['Institutional governance', 'Local approvals: ethics review or exemption, audit registration, consent decisions, data-access authorisation.', 'Your institution: never assume, always ask']
];
