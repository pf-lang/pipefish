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