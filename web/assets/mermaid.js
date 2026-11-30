let mermaidPromise;

async function getMermaid() {
    if (!mermaidPromise) {
        mermaidPromise = import(
            "https://cdn.jsdelivr.net/npm/mermaid@12/dist/mermaid.esm.min.mjs"
        ).then(({ default: mermaid }) => {
            const dark =
                document.documentElement.dataset.theme === "dark";

            mermaid.initialize({
                startOnLoad: false,
                securityLevel: "strict",

                theme: dark
                    ? "redux-dark-color"
                    : "redux-color",

                flowchart: {
                    minNodeWidth: 0
                }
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