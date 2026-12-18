## Introduction

As the `klee-service` component is meant to work with Pipefish-agnostic components, there is no need to produce a set of Pipefish-compatible buttons and widgets: they are all Pipefish-compatible.

We do however need components which can work with Pipefish code as text, correctly highlighting it and dealing with indents and outdents, and so on.

The components fit together in a nestable structure represented by the following diagram, where the `klee-` prefixes of the components are omitted throughout.

```
                                   |-->service
                        |-->coder--|
                        |     ^    |-->editor-->reader
                   ide--|     |
                        |     |
                        |--->tui             
```

- The `klee-service` you have already met. Let's take the others more or less from the inside out.

- The `klee-reader` is a box with one method, `display`, which takes Pipefish code and displays it highlighted in the box using the highlighter.

- The `klee-editor` allows you to edit the box, and has a `display` method wrapping around the `pf.reader`'s display method.

- The `klee-coder` has a `klee-editor` and a `klee-service`. It has `compile` and `do` methods which wrap around the methods of the `klee-service`, and a `display` method wrapping around the `klee-editor`'s `display` method. This is for when you want to be able to edit the code and compile and execute it but you don't need a TUI for anything.

- The `klee-tui` has a `klee-service` or something which, like the `klee-coder`, looks like one by having the same methods. The point of this is that if you just hook it up to a `klee-service`, then you get the `klee-tui` backed by whatever code the `klee-service` is running; but if you hook it up to the coder then it's backed by the `klee-coder` and the `klee-service` inside it, producing a `klee-ide`.

- The `klee-ide` contains a `klee-coder` and a `klee-tui`. It has `compile`, `do`, and `display` methods which wrap around the `klee-coder`'s equivalent methods.
 method, `create`, giving the location of the image file.

- A `klee-page` is one page rendered from a `.md` file, with fenced code compiled to Pipefish. The `klee-page` will contain `klee-ide`s, or `klee-reader`s, or whatever, depending on information in the fence tags of the fenced code, and `klee-images` if the markdown has images. It has one method, `create`, giving the location of the `.md` file.

- The `klee-book` generates `klee-pages` from a flat folder of `.md` files.



