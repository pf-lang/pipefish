let ready = null;

export function loadWasm() {
if (ready) {
return ready;
}

ready = new Promise(async (resolve, reject) => {
    try {
        if (!window.Go) {
            await loadScript(
                new URL("./wasm_exec.js", import.meta.url).href
            );
        }

        const go = new window.Go();

        window.pipefishReady = WebAssembly.instantiateStreaming(
            fetch(new URL("../klee/pipefish.wasm", import.meta.url)),
            go.importObject
        ).then(result => {
            return go.run(result.instance);
        }).catch(error => {
            console.error("Pipefish WASM startup failed:", error);
            throw error;
        });

        await waitForFunctions();

        await waitForFunctions();

        resolve();
    } catch (error) {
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

function waitForFunctions() {
return new Promise((resolve, reject) => {
const deadline = Date.now() + 10000;

    function check() {
        if (
            window.pipefishCompile &&
            window.pipefishGetErrorReport &&
            window.pipefishCompileMain &&
            window.pipefishCreateDirectory &&
            window.pipefishDeleteDirectory &&
            window.pipefishDeleteFile &&
            window.pipefishDo &&
            window.pipefishGetBookFileTree &&
            window.pipefishGetFilepath &&
            window.pipefishGetFileTree &&
            window.pipefishHighlight &&
            window.pipefishOpenBook &&
            window.pipefishReadBookFile &&
            window.pipefishReadFile &&
            window.pipefishRenamePath &&
            window.pipefishRenderMdAsHtml &&
            window.pipefishRevertFile &&
            window.pipefishUpdateFile &&
            window.pipefishWasmReady &&
            window.pipefishWriteBookFile &&
            window.pipefishZipDirectory
        ) {
            resolve();
            return;
        }

        if (Date.now() >= deadline) {
            reject(
                new Error(
                    "Pipefish WASM did not initialize its functions."
                )
            );
            return;
        }

        setTimeout(check, 10);
    }

    check();
});

}
