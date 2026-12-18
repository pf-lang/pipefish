import "./klee-coder.js";
import "./klee-tui.js";
import { setFlags } from "./assets/flags.js";

class PipefishIde extends HTMLElement {
    constructor() {
        super();

        const tui =
            document.createElement("klee-tui");

        const coder =
            document.createElement("klee-coder");

        coder.addEventListener("minimize", () => {
            this.classList.add("minimized");
        });

        coder.addEventListener("maximize", () => {
            this.classList.remove("minimized");
        });

        this.coder = coder;
        this.tui = tui;

        tui.service = coder;

        const shadow =
            this.attachShadow({ mode: "open" });

        const style =
            document.createElement("link");
        style.rel = "stylesheet";
        style.href =
            new URL("./assets/klee-ide.css", import.meta.url);

        const wrapper =
            document.createElement("div");
        wrapper.classList.add("service");

        wrapper.append(
            coder,
            tui
        );

        shadow.append(
            style,
            wrapper
        );

        this.ready = Promise.all([
            coder.ready,
            tui.ready
        ]);
    }

    connectedCallback() {
        this.initialize(this.textContent);
    }

    initialize(source, flags) {
        this.initialization = (async () => {
            setFlags(this, flags);

            await this.ready;
            await this.tui.initialize(source, this.flags);
        })();

        return this.initialization;
    }

    async build(fileExtractor, vfs) {
        await this.initialization;
        await this.tui.build(fileExtractor, vfs);
    }

    async do(line) {
        await this.ready;
        return this.tui.do(line);
    }
}

customElements.define(
    "klee-ide",
    PipefishIde
);