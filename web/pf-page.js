import "./pf-ide.js";
import { renderMermaid } from "./assets/mermaid.js";

class PfPage extends HTMLElement {
    static get observedAttributes() {
        return ["src", "title"];
    }

    connectedCallback() {
        if (this.getAttribute("src")) {
            this.load();
        }
    }

    attributeChangedCallback(name, oldValue, newValue) {
        if (
            name === "src" &&
            oldValue !== newValue &&
            this.isConnected
        ) {
            this.load();
        }
    }

    async load() {
        console.log("PF-PAGE LOAD", Date.now());
        await window.pipefishReady;

        const src = this.getAttribute("src");
        const title = this.getAttribute("title");

        const url = new URL(src, document.baseURI);
        url.searchParams.set("_", Date.now());

        const response = await fetch(url, {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error(
                `Could not load page "${src}" (${response.status}).`
            );
        }

        const markdown = await response.text();

        this.innerHTML = window.pipefishRenderMdAsHtml(markdown);

        console.log("ABOUT TO RENDER MERMAID");
        await renderMermaid(this);

        await this.buildEmbeddedElements();

        const h1 = document.createElement("h1");
        h1.textContent = title;

        this.prepend(h1);

        this.dispatchEvent(new Event("page-loaded"));
    }

    async buildEmbeddedElements(fileExtractor) {
        for (const element of this.children) {
            if (element.localName.startsWith("pf-")) {
                await element.build(fileExtractor);
            }
        }
    }
}

customElements.define("pf-page", PfPage);