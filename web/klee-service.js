import { setFlags } from "./assets/flags.js";
import { loadRenderer } from "./assets/renderer-wasm.js";
import { initializeLanguageService } from "./assets/language-servers.js";

// Original file contents, shared by all services using the same VFS.
const originalFiles = new WeakMap();

class PipefishService extends HTMLElement {
    constructor() {
        super();

        this.source = null;
        this.service = null;
        this.filepath = "";

        this.fileExtractor = async (path, filename) => {
            const url = new URL(
                filename,
                new URL(
                    path,
                    new URL("book/", document.baseURI)
                )
            );

            const response = await fetch(url, {
                cache: "no-store"
            });

            if (!response.ok) {
                throw new Error(
                    `Unable to load ${url}: ` +
                    `${response.status} ${response.statusText}`
                );
            }

            return new Uint8Array(await response.arrayBuffer());
        };
    }

    get language() {
        const language = this.getAttribute("language");

        if (!language) {
            throw new Error(
                "No language specified for klee-service"
            );
        }

        return language;
    }

    async initialize(source, flags) {
        this.initialization = (async () => {
            setFlags(this, flags);
            this.source = source;
        })();

        return this.initialization;
    }

    async build(fileExtractor, vfs) {
        this.renderer = await loadRenderer();
        await this.initialization;

        if (fileExtractor) {
            this.fileExtractor = fileExtractor;
        }

        this.vfs = vfs;

        return await this.compile(this.source);
    }

    getFilepath() {
        return this.filepath;
    }

    async compile(source) {
        if (!this.vfs) {
            throw new Error("No VFS was supplied to the service");
        }

        let files;

        const lines = source.replace(/\r\n/g, "\n").split("\n");

        if (lines[0].trim().startsWith("./")) {
            files = await this.loadDirectory(lines);
        } else {
            files = [
                {
                    path: "main.pf",
                    data: new TextEncoder().encode(source)
                }
            ];
        }

        this.filepath = "";

        for (const file of files) {
            if (
                !this.filepath &&
                file.path.endsWith(".pf")
            ) {
                this.filepath = file.path;
            }

            this.rememberOriginalFile(file.path, file.data);

            if (!this.vfs.fileExists(file.path)) {
                const slash = file.path.lastIndexOf("/");

                if (slash !== -1) {
                    this.vfs.createDirectory(file.path.slice(0, slash));
                }

                this.vfs.writeFile(file.path, file.data);
            }
        }

        if (!this.filepath) {
            throw new Error("No Pipefish source file was found");
        }

        this.service = await initializeLanguageService(
            this.language,
            this.filepath,
            this.vfs
        );

        await this.updateErrorReport(
            this.service.errorReport ??
            this.service.initializationError
        );

        this.source = source;
        return this.service;
    }

    async updateErrorReport(errorReport) {
        this.compileTimeErrors = errorReport
            ? this.renderer.renderMarkdown(errorReport)
            : "";
    }

    async getErrorReport() {
        return this.compileTimeErrors;
    }

    async loadDirectory(lines) {
        const base = lines[0].trim();
        const entries = this.parseDirectory(lines.slice(1));
        const files = [];

        for (const path of entries) {
            const data = await this.fileExtractor(base, path);

            files.push({
                path,
                data
            });
        }

        return files;
    }

    async compileMain() {
        await this.do("");
    }

    parseDirectory(lines) {
        const entries = [];
        const stack = [];

        for (const line of lines) {
            if (!line.trim()) {
                continue;
            }

            const match = line.match(/^(\s*)(.*)$/);
            const indent = match[1].replace(/\t/g, "    ").length;
            const name = match[2].trim();

            while (
                stack.length > 0 &&
                indent <= stack[stack.length - 1].indent
            ) {
                stack.pop();
            }

            const path =
                stack.length > 0
                    ? stack[stack.length - 1].path + name
                    : name;

            if (name.endsWith("/")) {
                stack.push({
                    indent,
                    path
                });
            } else {
                entries.push(path);
            }
        }

        return entries;
    }

    async do(line) {
        if (!this.service) {
            throw new Error("Service has not been initialized");
        }

        const response = await this.service.do(line);

        if (response?.ok === false) {
            throw new Error(response.error);
        }

        await this.updateErrorReport(response.errorReport);

        return response.result;
    }

    async highlight(source) {
        if (!this.service) {
            throw new Error("Service has not been initialized");
        }

        return this.service.highlight(source);
    }

    rememberOriginalFile(path, initialData) {
        let originals = originalFiles.get(this.vfs);

        if (!originals) {
            originals = new Map();
            originalFiles.set(this.vfs, originals);
        }

        const normalized = this.vfs.normalize(path);

        if (!originals.has(normalized)) {
            originals.set(
                normalized,
                this.vfs.fileExists(normalized)
                    ? this.vfs.readFile(normalized)
                    : new Uint8Array(initialData)
            );
        }
    }

    revertFile(path) {
        const normalized = this.vfs.normalize(path);
        const originals = originalFiles.get(this.vfs);

        if (!originals) {
            throw new Error(
                `no original version exists for ${normalized}`
            );
        }

        // Revert an individual file.
        if (originals.has(normalized)) {
            const original = originals.get(normalized);

            if (original === null) {
                if (this.vfs.fileExists(normalized)) {
                    this.vfs.deleteFile(normalized);
                }
            } else {
                this.vfs.writeFile(normalized, original);
            }

            return;
        }

        if (this.vfs.fileExists(normalized)) {
            throw new Error(
                `no original version exists for ${normalized}`
            );
        }

        // Revert a folder: remove its current files first.
        let currentFiles = [];

        try {
            currentFiles = this.vfs.getFilenames(normalized, true);
        } catch {
            // Go's old implementation ignored GetFilenames errors here.
        }

        for (const file of currentFiles) {
            this.vfs.deleteFile(file);
        }

        // Restore every original file belonging to this folder.
        for (const [file, original] of originals) {
            const belongs = normalized === "." ||
                file === normalized ||
                file.startsWith(`${normalized}/`);

            if (belongs) {
                this.vfs.writeFile(file, original);
            }
        }
    }
}

customElements.define(
    "klee-service",
    PipefishService
);