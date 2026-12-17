// Kept so the documented command still works. The About resource index and change log are now
// built with the homepage from one registry: see tools/site/build.mjs and content/site/registry.json.
//   node tools/about/build.mjs [--check]   is the same as   node tools/site/build.mjs [--check]
await import("../site/build.mjs");
