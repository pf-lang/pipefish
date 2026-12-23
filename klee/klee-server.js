let runtimeReady = null;

export async function initialize(filepath, vfs) {

    await loadRuntime();

    // A null VFS explicitly requests syntax-only operation.
    if (vfs === null) {
        return {
            errorReport: [],

            do() {
                throw new Error(
                    "Cannot execute code in a syntax-only service"
                );
            },

            say() {
                throw new Error(
                    "Cannot execute code in a syntax-only service"
                );
            },

            highlight(source) {
                return window.pipefishHighlight(source);
            }
        };
    }

    if (!filepath) {
        throw new Error(
            "A filepath is required when initializing a service"
        );
    }

    const response = await window.pipefishCompile(
        vfs,
        [filepath]
    );

    const serviceIndex = Number.isInteger(response?.serviceIndex)
        ? response.serviceIndex
        : null;

        return {
        errorReport: response?.errorReport ?? [],
        initializationError: serviceIndex === null
            ? response?.error || "Failed to initialize Pipefish"
            : null,

        initializationResult: {
            result: response?.result ?? "",
            errorReport: response?.errorReport ?? []
        },

        do(line) {
            if (serviceIndex === null) {
                throw new Error(
                    this.initializationError
                );
            }

            return window.pipefishDo(serviceIndex, line);
        },

        say(line) {
            if (serviceIndex === null) {
                throw new Error(
                    this.initializationError
                );
            }

            return window.pipefishDo(serviceIndex, line);
        },

        highlight(source) {
            return window.pipefishHighlight(source);
        }
    };
}

function loadRuntime() {
    if (runtimeReady) {
        return runtimeReady;
    }

    runtimeReady = (async () => {
        if (!window.Go) {
            await loadScript(
                new URL("./wasm_exec.js", import.meta.url).href
            );
        }

        const go = new window.Go();

        const result = await WebAssembly.instantiateStreaming(
            fetch(new URL("./pipefish.wasm", import.meta.url)),
            go.importObject
        );

        go.run(result.instance);

        await waitForFunctions();
    })().catch(error => {
        runtimeReady = null;
        throw error;
    });

    return runtimeReady;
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
                window.pipefishDo &&
                window.pipefishHighlight
            ) {
                resolve();
                return;
            }

            if (Date.now() >= deadline) {
                reject(
                    new Error(
                        "Pipefish runtime did not initialize"
                    )
                );
                return;
            }

            setTimeout(check, 10);
        }

        check();
    });
}