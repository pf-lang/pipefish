You can modify the behavior of components by adding flags after the tag on the code fence to say how they should behave. Flags follow the format for OS flags, beginning with `--` and being written in kebab-case. For every flag `--foo` there is a flag `--no-foo` meaning the opposite.

At present the only flag actually implemented is `--minimize` (and its opposite `--no-minimize`), which makes minimizable visual components start off minimized, like this:

```pf-ide --minimize
def

parity(i int) :
    i mod 2 == 0 :
        "even"
    else :
        "odd"
```
