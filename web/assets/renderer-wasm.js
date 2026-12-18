let ready = null;

export function loadRenderer() {
    if (ready) {
        return ready;
    }

    ready = new Promise(async (resolve, reject) => {
        try {
            if (!window.Go) {
                await loadScript(
                    new URL("../../klee/wasm_exec.js", import.meta.url).href
                );
            }

            const go = new window.Go();

            go.run(
                await WebAssembly.instantiateStreaming(
                    fetch(
                        new URL("./renderer.wasm", import.meta.url)
                    ),
                    go.importObject
                ).then(result => result.instance)
            ).catch(error => {
                console.error("Renderer WASM startup failed:", error);
                throw error;
            });

            await waitForRenderer();

            resolve({
                renderMarkdown: window.renderMarkdown
            });
        } catch (error) {
            ready = null;
            reject(error);
        }
    });

    return ready;
}

function loadScript(url) {
    return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = url;
        script.onload = resolve;
        script.onerror = reject;

        document.head.appendChild(script);
    });
}

function waitForRenderer() {
    return new Promise((resolve, reject) => {
        const deadline = Date.now() + 10000;

        function check() {
            if (
                window.renderMarkdown &&
                window.rendererWasmReady
            ) {
                resolve();
                return;
            }

            if (Date.now() >= deadline) {
                reject(
                    new Error(
                        "Renderer WASM did not initialize."
                    )
                );
                return;
            }

            setTimeout(check, 10);
        }

        check();
    });
}