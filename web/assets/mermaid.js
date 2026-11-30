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

    console.log("Mermaid: found", nodes.length, "diagrams");

    if (!nodes.length) return;

    try {
        const mermaid = await getMermaid();
        console.log("Mermaid: library loaded");

        await mermaid.run({ nodes });

        console.log("Mermaid: rendering completed");
    } catch (error) {
        console.error("Mermaid: rendering failed", error);
    }
}