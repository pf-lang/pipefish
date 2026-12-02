## Pipefish books are written in markdown

We suppose that almost everyone reading this book already knows what markdown is: for those who don't, you can find an introduction to it [here](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax). Pipefish books implement a subset of GitHub-flavored markdown. This is a work in progress and not all features are implemented (e.g. footnotes): they will all be supplied in later versions. Features implemented so far include:

- Headings
- Bold and italic text
- Inline code
- Blockquotes
- Alerts
- Unnumbered lists
- Fenced code blocks
- Tables
- Mermaid diagrams
- Links

The usual headings in a Pipefish book are `##` and `###`: `#` denotes the font automatically supplied for page titles and should usually not be used for anything else.

We will look at code blocks and how they can be used to contain runnable code in [a later page](Initializing-pf-components.md).

## The markdown toggle

On the right-hand-side of the main page area, near the top, you will see a button with the standard symbol for markdown. If you click on it, this will switch from viewing rendered markdown to editing the raw markdown. Clicking it again will switch back. Try it out! You can view and edit the markdown.

> [!TIP]
> If you regret your edits and want to know what this manual originally said, there is an option `Revert manual` in the dropdown `Books` menu at the top of this page.