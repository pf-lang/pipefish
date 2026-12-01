## Initializing pf-components from code

To initialize a pf-component from Pipefish code, you can simply put Pipefish code in backticks, with the opening backticks tagged with the name of the component you want to use (in this case `pf-ide`), like this:

```.md
\```pf-ide
def

double(x) :
   2 * x
\```
```

And this creates the component.

```pf-ide
def

double(x) :
   2 * x
```

## Initializing components from files

Alternatively, you can initialize the component from files in the VFS. These files must be inside the book's directory, or a subdirectory, because they need to be pushed to GitHub Pages along with the book.

You specify which files you want the component to use in a **file manifest**, giving paths from the root folder of the book to the files you want in a format like this:

```.md
\```pf-ide
./rofl/
    README.md
    rofl.pf
    lib/
        logic
        math
        sugar
        variables
    examples/
        functions
\```
```

... which renders as the following IDE:

```pf-ide
./rofl/
    README.md
    rofl.pf
    lib/
        logic
        math
        sugar
        variables
    examples/
        functions
```

If you look in the file system of the IDE, you will see that all the files mentioned are there in a file-system with the same structure, i.e. it has  `lib` and `examples` subfolders.

By default, the IDE opens with all the files in the root of the folder open, in the order they're mentioned in the manifest, and the service is built from the first `.pf` file mentioned. There is currently no way to modify this, but [flags](Flags.md) will be added in future versions.

## Note about the file manifest

At runtime, a pf-component only knows about the existence of files mentioned in its manifest or in the manifest of another pf-component on the same page. It *can't* see files just because they're in the book's folder. This is because of how JavaScript works and is not negotiable.

To demonstrate this, there's a file `OTHER_README.md` in the `rofl` folder of the book, which you can see perfectly well if you use Pipefish Author's `Files` menu to look in `./using-pf-author/rofl/`, but which you will *not* see if you use the IDE's `Files` menu, because it wasn't mentioned in the manifest.