# OrthoSG public website

This repository contains the sole canonical OrthoSG public website at <https://www.orthosg.org/>.

It is a static HTML, CSS and JavaScript site with no build step, package dependencies, tracking or internal data collection. The homepage links to the Atlas, Literature digest, finals practice prompts, Research playbook, Arcade and the Google feedback form.

## Files

```text
index.html       Canonical landing page (Atlas question hero, daily picks, finals prompts)
about.html       About page in eight chapters: purpose, editor, ecosystem, principles, review status, change log
about.css        Styles for about.html only (scoped to body.ab)
about.js         About page figure highlighting and change-log reveal
content/about/changelog.json   Change log data; render with: node tools/about/build.mjs (--check in CI)
about3d.js       About page 3D femur (plain WebGL, loads after idle; SVG drawings remain the fallback)
img/about-femur.bin            3D femur model; rebuild with: python3 tools/about/femur3d_build.py
tools/about/femur.py           Generator for the 2D fallback drawing (provenance only)
404.html         Branded not-found page returning visitors to the homepage
styles.css       Styles for 404.html (index and about use home.css)
script.js        Motion controls and prompt-copy behaviour
favicon.svg      Browser icon
og.png           Social preview image
sitemap.xml      Canonical public URLs
robots.txt       Search crawler configuration
```

## Local preview

Serve this directory with any static HTTP server. Opening files directly is insufficient for route and missing-asset checks.

## Hosting and redirects

Vercel is the current host. Do not add redirect-stub HTML files to this repository.

## Release boundary

Do not push or deploy without explicit authorisation. Before release, verify responsive layout, internal navigation, prompt copying, protected external destinations, browser-console errors and missing assets. Deleted files remain recoverable from Git history.
