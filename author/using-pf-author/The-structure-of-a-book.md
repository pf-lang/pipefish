## The file structure of a book

A well-formed Pipefish book consists of a folder of markdown files, the pages of the book, plus other assets which may be dumped in with the markdown but more sensibly occupy their own subfolders.

One of the pages must be `Contents.md`. You may not be aware that every valid Pipefish book has a `Contents.md` file, because there is no obligation to make it visible. However, it has to be there as a menifest of what the chapters of the book are, and what order the pages come in, and inded the title of the book. If you look in the sidebar you will find the "Contents" page of this book listed under the last chapter heading, "Unused pages", and you may find it instructive to look at it and its raw markdown.

## The structure of the Contents file

### The header

The header of the `Contents.md` file looks schematically like this:

```Contents.md
## Title of the book.

- [Icon](link to icon)
- [Logo](link to logo)
- [Description of link in top nav](link)
- [Description of other link in top nav](other link)
- [Description of last link in top nav](otherlast link)
```

It is not of course necessary to have any top nav if you don't want it. The `Icon` and `Logo` links specify the icon of the book in browser tabs, and the logo of the book in the header: if they are omitted then the icon will be the nazar emoji , and the logo will be Rene-the-Pipefish.

## The other sections

These are just chapter headings, with pages listed in them. So for example the `Contents.md` file of this book you're reading begins like this:

```Contents.md
## Using Pipefish Author

## Introduction

- Introduction

## Editing and publishing books

- Markdown
- The structure of a book
- The Files menu
- The Books menu

... etc
```

## The other .md files

The names of the pages should correspond to the other `.md` files in the root folder of the book. Specifically, each page name can be converted to its corresponding `.md` file by replacing the spaces and punctuation in it with the `-` character and adding the `.md` suffix, so that for example a page called "How to attract unicorns" corresponds to a file `How-to-attract-unicorns.md`.

> [!TIP]
> When you want to make internal links within a book, you can and should do so by linking to the relevant `.md` file.

## The landing page

A direct link to a Pipefish book without specifying the page will always take you to the first page of the first chapter.

## Unused pages

The "Unused pages" chapter heading doesn't appear in the `Contents.md` file nor in the book as published: it's where Pipefish Author displays the markdown files in the root folder of a book which aren't listed in `Contents.md`, so that you can find and navigate to them.
