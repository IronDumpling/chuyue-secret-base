# Versions live in the frontmatter, Chapters are files; only the page treats them alike

Status: accepted (2026-11-28)

## Context

Several Projects are one thing in several versions (Signal Android has four), written as `### Version N` sections with their links mixed into `github:`. The long novels are single files of up to 60 KB that cannot be read, shared or edited one chapter at a time. Both look like "a Project made of parts", and the author wanted them to look the same on the site.

A single "parts" model was considered: every Project may be a folder of part files, each with a `kind` (version or chapter). It was rejected. A version is a paragraph and a few links that readers compare on one page, a chapter is a long text with its own URL, so the two need different fields, forms and routes; one model would only hide that difference behind `kind`, give every category a second level, and turn a one-paragraph version into a file and a page of its own.

## Decision

- A **Version** is an entry of the Project's `versions` list (name, tab text, summary, images, links, body). It has no file and no URL, only `#v{n}` on the page. A Project with versions has an empty body; the build fails otherwise.
- A **Work** is a folder in a portfolio category: `index.<lang>.mdx` is the Project, each other file is a **Chapter** with its own URL. Chapters fall back to the other language one by one. A Work folder holds no folders.
- The site shows both as the same **folder stack** (`components/shared/folder-stack/`). The stack's layout is a pure function (`lib/folder-stack.ts`).
- The CMS edits versions inside the Project's form, and Works and Chapters as their own collections (only for novel for now).

## Consequences

- The table of contents, read-aloud and the share images keep working per page; a chapter shares its Work's images.
- A version link uses its position (`#v2`), so inserting a version in the middle changes old links.
- Every other category can hold Works without code changes, but its CMS collections have to be added.
