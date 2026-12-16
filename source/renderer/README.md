This contains Go code that knows how to render a Klee page as HTML.

It wraps around things in the Pipefish repo because that contains code for parsing markdown and rendering it in the terminal. Eventually I will split the markdown handling into a separate library with its own repo, but until then this arrangement can cause no trouble to anyone other than myself.