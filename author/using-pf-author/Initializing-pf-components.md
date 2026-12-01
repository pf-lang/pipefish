## Initializing components from code

You can simply put Pipefish code in backticks, with the opening backticks tagged with the name of the component you want to use (in this case `pf-ide`), and this creates the component.

```pf-ide
def

double(x) :
   2 * x
```

## Initializing components from files

Alternatively, we can initialize the component from files in the VFS. These files must be inside the book's directory, or a subdirectory, because they need to be pushed to GitHub Pages along with the book.

We specify which files we want to use in a **file manifest**, giving paths from the root folder of the book to files in a format like this:

```
./folder/
    file.pf
    otherFile.pf
    textFile.txt
    README.md
    innerFolder/
        moreText.txt
./otherFolder/
    image.bmp
```

> [!NOTE]
> At runtime, a pf-component only knows about the existence of files mentioned in its manifest or in the manifest of another pf-component on the same page. It *can't* see files just because they're in the book's folder. This is because of how JavaScript works and is not negotiable.

