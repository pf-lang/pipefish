```klee-ide
import

NULL::"net/js"

cmd

greet(name string) :
    post JavaScript --
    	console.log("Hello " + |name| + "!")

def

add(x, y) :
	eval JavaScript --
		return |x| + |y|
```