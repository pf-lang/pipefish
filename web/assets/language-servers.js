const LANGUAGE_SERVER = new Map([
    ["pf", new URL(
        "https://pf-lang.github.io/pipefish/klee/"
    )]
]);

const loadedServers = new Map();

async function loadLanguageServer(language) {
    const directory = LANGUAGE_SERVER.get(language);

    if (!directory) {
        throw new Error(
            `No language server is registered for language "${language}"`
        );
    }

    if (!loadedServers.has(language)) {
        const loading = import(
            new URL("klee-server.js", directory).href
        );

        loadedServers.set(language, loading);

        loading.catch(() => {
            loadedServers.delete(language);
        });
    }

    return loadedServers.get(language);
}

export async function initializeLanguageService(
    language,
    filepath,
    vfs
) {
    if (!language) {
        throw new Error("No language specified");
    }

    const server = await loadLanguageServer(language);

    if (typeof server.initialize !== "function") {
        throw new Error(
            `Language server "${language}" does not export initialize()`
        );
    }

    return server.initialize(filepath, vfs);
}