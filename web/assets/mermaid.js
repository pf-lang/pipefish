let mermaidPromise;

async function getMermaid() {
    if (!mermaidPromise) {
        mermaidPromise = import(
            "https://cdn.jsdelivr.net/npm/mermaid@12/dist/mermaid.esm.min.mjs"
        ).then(({ default: mermaid }) => {
            mermaid.initialize({
                startOnLoad: false,
                securityLevel: "strict"
            });

            return mermaid;
        });
    }

    return mermaidPromise;
}

export async function renderMermaid(container) {
    const nodes = container.querySelectorAll("pre.mermaid");

    if (!nodes.length) return;

    const mermaid = await getMermaid();

    await mermaid.run({ nodes });
}