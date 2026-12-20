'use strict';
// Activities that can be flagged as weak spots, with where each one lives. Labels are display text only and
// are never stored. Pages still in draft are marked so the list can say so.
(function (root) {
  const viva = 'paediatric-fracture-principles paediatric-elbow-fractures paediatric-forearm-fractures paediatric-femoral-shaft-fractures paediatric-ankle-and-foot-fractures multiply-injured-child non-accidental-injury slipped-capital-femoral-epiphysis developmental-dysplasia-of-the-hip perthes-disease clubfoot bone-and-joint-infection lower-limb-malalignment-principles rotational-profile-and-derotation rickets-and-blount-disease leg-length-discrepancy cerebral-palsy-assessment cerebral-palsy-lower-limb brachial-plexus-birth-palsy scoliosis torticollis osteogenesis-imperfecta skeletal-dysplasias osteochondroses-and-apophysitis paediatric-acl-injury patellofemoral-instability'.split(' ');
  const title = (slug) => { const s = slug.replace(/-/g, ' ').replace(/\bacl\b/, 'ACL'); return s.charAt(0).toUpperCase() + s.slice(1); };
  const items = [];
  for (const id of viva) items.push({ kind: 'viva', id, label: title(id), href: '/viva/#' + id, draft: false });
  [['kocher', 'Kocher criteria'], ['ottawa-ankle', 'Ottawa ankle rules'], ['ottawa-knee', 'Ottawa knee rule'], ['mess', 'Mangled Extremity Severity Score'],
    ['scfe', 'SCFE slip angle and stability'], ['pirani', 'Pirani clubfoot score'], ['paley', 'Paley multiplier']]
    .forEach(([id, label]) => items.push({ kind: 'tool', id, label, href: '/tools#' + id, draft: false }));
  [['klein', "Klein's line"], ['ahl', 'Anterior humeral line'], ['cobb', 'Cobb angle'], ['baumann', "Baumann's angle"], ['shenton', "Shenton's line"], ['critoe', 'CRITOE order']]
    .forEach(([id, label]) => items.push({ kind: 'drill', id, label, href: '/lab/draw-the-line/#' + id, draft: false }));
  items.push({ kind: 'sim', id: 'scfe-pinning', label: 'SCFE pinning in situ', href: '/lab/scfe-pinning/', draft: false });
  const byKey = new Map(items.map((i) => [i.kind + ':' + i.id, i]));
  const api = { items, get: (r) => byKey.get(r.kind + ':' + r.id) || null };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSG_WEAK_CAT = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
