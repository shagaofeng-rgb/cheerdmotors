# Cheerdmotors indexation audit: 2026-11-01

Scope: only the cheerdmotors repository and Vercel project. No database records, articles, publication statuses, timestamps, Blog webhook credentials, or external domains are modified.

## Evidence and limits

The authenticated GSC overview was read on 2026-11-01: report last updated 2026-10-23; 97 indexed and 185 excluded (174 discovered/not indexed, 5 noindex, 5 redirects, 1 crawled/not indexed). All four categories show validation Not Started. Excluded totals are not defect totals.

The browser connection then failed repeatedly with an unattached debugger and a computer-use service startup failure. Consequently the affected-URL export, its last crawl fields, category membership and individual validation details were not retrieved. The server's sensitive Google key is not exportable. URL Inspection was not executed. No indexing requests or GSC validation were initiated. Public HTTP crawling is not URL Inspection and does not establish Google's current index state.

## Public inventory

Raw artifacts: `output/indexation-2026-11-01/`. Before-deployment snapshots are in `before/`. The CSV is a public URL disposition inventory, NOT the requested GSC export. Unknown Google fields are explicitly marked as unavailable.

- All 268 sitemap URLs returned 200: 10 static pages, 9 products, 229 news and 20 blog posts.
- All 268 have self-referencing canonical URLs; no noindex was found among these sitemap URLs.
- No byte-equivalent extracted article bodies were found; this does not establish originality or exclude near-duplicates.
- 6 sitemap Blog URLs share truncated SEO titles despite different complete article titles.
- Of the sitemap inventory pages, 220 News and 11 Blog URLs have no direct incoming link from another inventory page. Pagination pages were not included in this incoming-link metric: these are NOT proven orphan pages.
- At least 65 News body samples repeat the headings/phrases "What the original source reports", "How to read this update" and "COWIN model context". Other news use shorter summaries. Full originality, source accuracy and reuse rights require editorial review; word count alone is not an exclusion criterion.
- `supplemental.json` records 10 further Blog URLs discovered through four archive pages; all are 200 with noindex/follow and excluded from the Blog sitemap. Existing title-based deduplication explains this intended exclusion, but these 10 cannot be equated with the five GSC examples without the export.
- `/admin/login` is 200/noindex/nofollow; `/search` is 200/noindex/follow. Preserve these intentional exclusions.
- HTTP and www homepage variants resolve to `https://cheerdmotors.com/`. Preserve their canonical redirects. The exact five GSC redirect examples remain unknown.

## Confirmed fixes

| Template | Before | Change | Disposition |
| --- | --- | --- | --- |
| `/news?page=...`, `/blog?page=...` | Out-of-range pages displayed the last page but canonicalized to the requested nonexistent page. Production `news?page=999999` returned 200. Negative/fractional/invalid values also created aliases. | Validate positive integer page values; return 404 for invalid/out-of-range pages. Keep real pagination self-canonical. | Fixed in code; verify deployment; await Google recrawl. |
| Blog detail SEO title | Different full titles had colliding truncated SEO titles. | Use the full article title plus COWIN only when distinct articles collide on an SEO title. | Fixed in code; await Google recrawl. |
| News and Blog detail reading links | The same newest three articles were selected for most pages. | Link to chronological neighbours, creating a path in both directions through older articles. | Fixed in code; await Google recrawl. |
| Historical duplicate Blog, admin, search | Existing intentional noindex rules. | Preserve. | Intentionally excluded; exact GSC category membership lacks evidence. |
| 174 discovered/not indexed URLs | Their category membership and crawl records are unavailable. | Do not manufacture membership from sitemap data or assume all are news. Join GSC export to the CSV when connection is restored. | Insufficient evidence. |

## Editorial disposition framework

For each news URL the CSV retains its title, real lastmod, body sample/hash, canonical and incoming-link observations. Review high-quality product-related news first. Expand only with verified source facts and specific buyer implications. Generic car, charging infrastructure, deal-roundup or unrelated technology items need editorial review; do not auto-rewrite facts, update all dates to today, or mass-noindex them.

Repeated titles or source URLs are candidates for consolidation only after comparing the actual body and confirming a preferred article. Keep historical access until that review is done. News automation remains removed. Third-party manual Blog publication stays intact.

## Cross-domain comparison

Read-only comparison: cheerdmotos.com redirects to www.cheerdmotos.com, which returns 200 and self-canonicalizes. Both sites use COWIN and sell electric dirt bikes, e-bikes and mobility products. The other site exposes XCEED at `/products/xceed-electric-dirt-bike`; this site uses `/products/xceed`. Its sitemap is a six-part index.

This confirms overlapping brand/product positioning, not proven cross-domain text duplication or Google's canonical selection. Do not add a cross-domain canonical, redirect or migration rule without deciding the business role of each domain and comparing individual pages. No other repository or deployment was changed.

## Verification and follow-up

Build and TypeScript checks must pass. Regression includes valid page-2 canonical, nonexistent/invalid pages returning 404, archive-link coverage, distinct titles, existing desktop/mobile flows, protected endpoints and unchanged Blog Webhook.

After deployment, re-crawl all sitemap pages and compare titles/incoming links to before. Preserve sitemap counts and real publication/update dates. Keep Google Cron `0 9 * * 1` (Monday 17:00 Asia/Shanghai) and News Cron absent.

Local verification: production build and TypeScript passed; four focused Playwright checks passed (archive links/title collisions, pagination, protected APIs, Blog webhook). The full viewport browser suite was not completed: the bundled Playwright browser was missing and the installed Chrome stalled during context/page startup. That run was interrupted and is not reported as passed. Health read returned 229 News / 30 Blog with KV configured.

Pending GSC work: recover the browser connection; export all four category tables and validation details; join exact URLs to the disposition CSV; sample 3 core products and 3 editorially approved articles with URL Inspection, recording last crawl and Google/user canonical. No bulk indexing requests. Compare trends only after a later GSC update/recrawl; do not report an index gain from an immediate HTTP retest.

Rollback: restore the pre-change files from `backups/indexation-20261101/`, or revert the scoped fix commit and deploy. Database restoration is unnecessary because no database writes were performed.

References: [Google URL Inspection API](https://developers.google.com/webmaster-tools/v1/urlInspection.index/inspect), [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).
