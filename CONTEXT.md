# Chuyue site

A personal site with two sections: a **blog** that is read, and a **portfolio** that is browsed. The site repository builds and deploys it; the text and images live in a separate repository, `chuyue-content`, checked out into `content/`.

## Language

**Section**:
One of the two halves of the site, `blog` or `portfolio`. Each has its own categories and its own way of showing them (the blog is a list, the portfolio is a grid of cards).
_Avoid_: area, tab

**Category**:
The place a **Post** or **Project** belongs to: `films`, `games`, `photography`. A category's id is its folder name in `content/` and the segment in its URL. Ids are unique within a section.
_Avoid_: type, tag

**Group**:
A set of categories shown together in the filter menu (`reviews`, `computing`). It exists only for the menu: it is never in a folder name or a URL, so regrouping changes no files and no links. A group with a single category (`moments`) has no second menu level.
_Avoid_: parent category, section

**Post**:
One entry in the blog: a review or a moment.

**Project**:
One entry in the portfolio: an application, a game, a piece of systems or AI work, a photo series, an illustration.

**Entry**:
A Post or a Project, in one language, as the site and the build scripts load it (`lib/entries.ts`). It knows its category, group, URL target and the languages it is really written in; a missing translation is served as the other language and marked as a fallback.
_Avoid_: item, article, MDX file

**Context**:
Where a Project was made (`course`, `research`, `work`, `personal`). It is a label on the card, not a category.
_Avoid_: category

**Taxonomy**:
The list of sections, groups and categories, defined in `lib/taxonomy.ts`. The content folders must match it or the build fails.

**Version**:
One stage of a Project's evolution (Signal Android V1–V4). It lives in the Project's `versions` frontmatter list, not in a file of its own, and has no URL: the page shows it at `#v2`. A Project with versions has an empty body.
_Avoid_: sub-project, part

**Work**:
A Project stored as a folder: `index.<lang>.mdx` is the Project itself, every other file in the folder is one of its Chapters. A long novel or script is a Work; a short one stays a single file.
_Avoid_: book (a Work can be a screenplay)

**Chapter**:
One file of a Work, with its own URL (`/portfolio/novel/<work>/02/`). An act of a screenplay is a Chapter too. The index file's body, when there is one, is shown first as the prologue.
_Avoid_: part, page

**Folder stack**:
How a Project's Versions or a Work's Chapters are shown: the open one in front, the earlier ones stacked above it and the later ones below, each showing its tab. It is only a presentation; the data has no common "part" concept (docs/adr/0002).
_Avoid_: tabs, parts

**Visitor**:
A random id a browser makes for itself on first use and keeps in local storage. It is a browser, not a person: another browser or a cleared storage is a new Visitor.
_Avoid_: user, reader account

**View**:
One Visitor reading one Entry, counted once the page has been visible for 3 seconds in total. The same Visitor counts again once 30 minutes have passed since their last counted View of that Entry, with no daily cap; a reload or another Chapter within those 30 minutes is not another View.
_Avoid_: hit, page view

**Reaction**:
One emoji one Visitor gave one Entry. Any single emoji can be one; the defaults are 👍 (Like), 👀 (Looking) and ❤️ (Love). A Visitor has each emoji at most once per Entry and can take it back.
_Avoid_: like, vote

## Relationships

- A Section has one or more Groups; a Group has one or more Categories; a Post or Project is in exactly one Category.
- A Project has zero or more Versions, or is a Work with Chapters, never both.
- Display names of groups, categories and contexts are in the dictionaries, one per language, not in the taxonomy.
- Views and Reactions belong to an Entry, keyed `section/category/slug`: both languages and every Chapter of a Work share the Entry's numbers. They live in the stats worker's database, not in the content (docs/adr/0004).

## Flagged ambiguities

- "Type" used to mean review/casual and was a folder level and a URL segment. It is gone: whether a Post is a review now follows from its Group.
- "Student project" was a category. It is a **Context** (`course`) now, because a course project is also an application, a game, systems or AI work.
