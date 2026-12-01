## Introduction

The **Books** menu tells Pipefish Author to treat certain folders as books, and what to do with them when it does.

We should be clear about the division of responsibilities. There is no option anywhere in the menus to create a book, or to create a page in a book, *as such*. What you can do is use the **Files** menu to create a folder just like any other folder, use the **Files** menu to create `.md` pages in the root of that folder just like you'd create any other file, and then use the **Books** menu's **Open folder as book** to tell Pipefish Author to treat the folder as a book.

## The menu

The menu options are as follows:

* **Open folder as book**. This will try to do as it says and open the folder as a book, putting a new `Contents.md` file in the root of the folder if it isn't there, and otherwise using it to build the sidebar and display the book.

* **Publish book**. If the book is already associated with a folder in a GitHub Pages repo, then this will push your pages to the repo. If the book *isn't* already associated with a repo, then a pop-up dialog will let you associate it with a repo, a folder in that repo, and with an access token. Other files and folders in the repo will not be affected, and it may be convenient to keep mutiple books in the same repo using the same access token.

> [!NOTE]
> The **Publish book** dialog will stay open for the few seconds it takes to push your book to GitHub Pages, and then announce success and offer you a link to the book. However, it may take a few seconds more for GitHub Pages to actually start displaying the new version you published, so don't be alarmed if your changes aren't immediately visible.

* **Download book**. This will download a zip file with the same name as the book's folder, containing an `index.html` file and a `books` folder with its contents: or, to put it another way, containing the same thing that **Publish book** pushes to GitHub Pages, in case you want to host it somewhere else.

* **Revert sample book**. This book that you are reading is also a sandbox you can play around in, inspecting its markdown and editing it, and this option lets you restore it to its original state.