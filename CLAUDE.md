# Beantage site (beantagecoffee.com)

## What
Static bilingual site on GitHub Pages: home, the experience (private cupping and walking
tour), the book, FAQ, the mouth viewer at /boca/ and the latte art and etching tutorials.
Spanish is the default; every page has an English twin under /en/ linked by hreflang and
data-lang-link. Plain HTML and CSS written by hand, no framework, no build step except
scripts/build_sitemap.py.

## Why
The site sells the two experiences and backs them with teaching material the visitors can
trust. Every number on a page carries a numbered source; what no source backs is written
as practice advice, never as a fact. The viewer at /boca/ is generated from the head-sensor
project so that its texts stay audited sentence by sentence.

## How
- Serve locally: `python3 -m http.server 8834` from the repo root; check desktop, phone
  and the 860 to 1100 px widths, light and dark theme.
- After adding or renaming a page: add it to PAIRS in scripts/build_sitemap.py, run
  `python3 scripts/build_sitemap.py`, add its line to llms.txt and the README table, and
  its links to the nav and the footer of every page that has `nav-principal`.
- After changing assets/css/site.css: bump the `?v=` of the stylesheet link in every page.
- Before a commit: a link check (every href that starts with / resolves to a file or an
  index.html) and `grep -rc $'\u2014'` printing 0 on every edited file.
- The viewer: never edit boca/ here. Build it in ~/head-sensor
  (`assets/venv/bin/python src/viewer/build.py --no-export`, then
  `python3 src/viewer/tools/verify.py`) and copy it with
  `assets/venv/bin/python src/viewer/tools/site_copy.py <this repo>/boca --index`.
  The copy tool refuses pending sentences and any folder not named boca.
- Texts with figures go through an independent reviewer that contrasts each claim with its
  source before publishing (research and reviews live in .claude/investigacion, local).
- Web searches are done by Haiku subagents; orchestration files are in .claude/orquesta
  (linked to head-sensor).

## Non-negotiables
- No push and no merge to main without the owner's explicit order (push to main deploys).
- No sentence pending audit and no figure without a source goes public.
- boca/ is never edited by hand.
- The owner's face and personal data are never published.
- No em-dash anywhere; en-dashes only for ranges.
