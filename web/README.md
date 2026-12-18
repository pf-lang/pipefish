These are the main components used by Klee to build a book.

## The book and page components

* `klee-book` renders a folder of `.md` files as a book. The `index.html` file of a Klee book basically just declares that a `klee-book` component exists and tells it where the folder lives.

* `klee-page` renders a single `.md` file as a page.

* `klee-author` is `klee-book` with some features added on to let you edit a Klee book, and is of course used to drive the Klee Author web page.

* `klee-writer` is to `klee-page` as `klee-author` is to `klee-book`.

## The matryoshka diagram

This shows the relationship between the components.

```
                          |-> klee-editor -> klee-reader
          |-> klee-coder -| 
klee-ide -|      ^        |-> klee-service
          |      |
          |-> klee-tui
```

Any of these can be a top-level component within the page. We can also have a `klee-tui` without a klee-coder, like this:

```
klee-tui -> klee-service
```

This is because the `klee-coder`, like everything else with a `klee-service` inside it, satisfies the same interface as a `klee-service`, and when a `klee-tui` is plugged into a `klee-ide`, it is just using the `klee-coder` as a `klee-service`.