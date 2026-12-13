# Reader data lives in D1, author content stays in git

Status: accepted (2026-12-12)

## Context

Readers can now react to a Post or Project with any emoji and the site counts views, so the lists can be sorted by either. The site is a static export on GitHub Pages: it has no server of its own, and anything that writes has to hold a credential somewhere a reader's browser cannot read it.

Writing reader data back into `chuyue-content` would need a GitHub token. A token in a static page is public, and GitHub cannot limit one to a single file or rate-limit anonymous writers, so anyone could rewrite the content. giscus stores reactions in GitHub Discussions, but every reader would need a GitHub account and the reactions are limited to GitHub's eight.

## Decision

- What the author writes (text, images, front matter) stays in git (`chuyue-content`), read at build time. What readers produce (Views, Reactions) lives in a Cloudflare D1 database behind one Worker (`workers/stats/`). The two never mix: the build does not read D1, the worker does not read content.
- The site reads and writes the worker from the browser only. Without `NEXT_PUBLIC_STATS_API`, or when the worker cannot be reached, no stats UI appears and every page reads as before.
- Readers are anonymous Visitors (a random id in local storage). Each emoji counts once per Visitor per Entry; a View after 3 seconds visible, and again 30 minutes after that Visitor's last counted View of the Entry, so rereading counts (amended 2026-12-13; it was once per UTC day). Writes are limited per hashed IP per UTC day, views and reactions apart: views 200 per Entry and 2,000 in total, reactions 20 per Entry and 300 in total. The limits only bound abuse from one IP; they are not part of what a View is, and shared IPs (offices, schools, mobile carriers) must stay well under them; IPs are stored only as a salted, per-day SHA-256, and visitor ids only as a salted hash per Entry, so rows cannot link one browser across Entries; a Reaction keeps its day, not its time.
- Numbers are keyed `section/category/slug`: no language and no chapter, so both languages and all Chapters of a Work share one count.

## Consequences

- Every count starts at 0; nothing is migrated from the old `feat/backend` likes experiment.
- Renaming a category or slug changes the key. The rows must be updated in D1 by hand (README: Views and reactions).
- The owner has a Cloudflare account to keep, and the free plan's daily limits apply; past them the site just shows no numbers.
- `*.workers.dev` is often unreachable from mainland China, where readers then see no stats until a custom domain is set up.
- A Visitor is a browser, not a person: clearing storage allows another Reaction. The IP limit bounds that, not more.
