# Chuyue Secret Base

**Website:** [https://irondumpling.github.io/chuyue-secret-base/](https://irondumpling.github.io/chuyue-secret-base/)

Chuyue Zhang's personal corner of the internet: a portfolio of the things built, and a blog about the things watched, played, read, listened to and photographed. The whole site is available in English and 中文.

## Pages

| Page | What you'll find |
| --- | --- |
| **Home** | A short introduction and the way into everything else. |
| **About** | Who Chuyue is and what they care about. |
| **Portfolio** | Projects, grouped by category (see below). |
| **Blog** | Reviews, recommendations and casual posts (see below). |
| **Skills** | The tools, languages and technologies Chuyue works with. |
| **Experiences** | Work and study history. |
| **Contact** | Where to reach Chuyue. |

A PDF résumé is also available from the site.

## Portfolio

Every project has its own page with a description, screenshots, tags for the tech used, and links to the source code on GitHub or a live demo where there is one.

- **Student Projects**: coursework and school projects.
- **Work Projects**: things built professionally.
- **Video Games**: games made by Chuyue.
- **Applications**: apps and tools.

## Blog

Posts are sorted by category, and each category has two kinds of posts:

- **Reviews**: a write-up with a star rating, for example of a film, an album or a book.
- **Casual**: loose thoughts and notes with no rating.

Categories:

- Photography
- Illustration
- Films & Shows
- Music
- Video Games
- Books

Posts carry tags and a date, and every post has a share card, so links look good when sent in a chat or posted on social media.

## Languages

- English: `/en/`
- 中文: `/zh/`

Posts and projects are written separately in each language rather than machine-translated. If a post only exists in one language, the other version of the site shows it with a short notice. Opening the root address takes you to the language you used last, or to English if this is your first visit.

## Reading Experience

- Light and dark themes, switchable from the page.
- Works on phones, tablets and desktops.

## Views and reactions (optional)

Readers can leave any emoji on a post or project, and the site counts views and can sort the lists by views or reactions. The numbers come from a small Cloudflare Worker with a D1 database in `workers/stats/` (docs/adr/0004). Without it the site works exactly as before, just without numbers.

One-time setup for the owner:

1. Sign up for Cloudflare (the free plan is enough).
2. `cd workers/stats && npm install && npx wrangler login`
3. `npx wrangler d1 create chuyue-stats`, and put the `database_id` it prints into `wrangler.toml`.
4. `npm run migrate`
5. `npx wrangler secret put VOTER_SALT`, and enter a long random string (it hashes IP addresses and visitor ids before they are stored).
6. `npm run deploy`, and note the worker's address it prints.
7. In the GitHub repository, Settings → Secrets and variables → Actions → Variables, add `STATS_API_URL` with that address, then run the deploy workflow again.

To try it locally: `cp .dev.vars.example .dev.vars`, `npm run migrate:local`, `npx wrangler dev`, and in the site's `.env.local` set `NEXT_PUBLIC_STATS_API=http://localhost:8787`.

Good to know:

- Renaming a category or slug changes the id the numbers are stored under. Move them with `npx wrangler d1 execute chuyue-stats --remote --command "UPDATE view_totals SET entry='blog/films/new' WHERE entry='blog/films/old'; UPDATE reactions SET entry='blog/films/new' WHERE entry='blog/films/old';"`
- Back up with `npx wrangler d1 export chuyue-stats --remote --output backup.sql`.
- Free plan limits: 100,000 worker requests a day; D1 5 million rows read, 100,000 rows written and 5 GB stored. Past a limit the worker answers with errors until the next UTC day, and the site simply shows no numbers.
- Each IP can count 200 views per post and 2,000 in total per UTC day, and separately make 20 reaction changes per post and 300 in total. A reader's view counts again 30 minutes after their last counted view of the same post.
- `*.workers.dev` addresses are often unreachable from mainland China; a custom domain on Cloudflare helps.

## License

All rights reserved. The text, images and projects on the site belong to Chuyue Zhang.
