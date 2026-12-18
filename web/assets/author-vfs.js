import { VFS } from "./vfs.js";
import {
    load,
    save
} from "./author-storage.js";

const SAMPLE_BOOK_FILES = [
    "Contents.md",
    "Flags.md",
    "Initializing-Klee-components.md",
    "Introduction.md",
    "Markdown.md",
    "The-Books-menu.md",
    "The-Klee-components.md",
    "The-structure-of-a-book.md",
    "rofl/examples/functions",
    "rofl/lib/logic",
    "rofl/lib/math",
    "rofl/lib/sugar",
    "rofl/lib/variables",
    "rofl/OTHER_README.md",
    "rofl/README.md",
    "rofl/rofl.pf",
];

function filesFromVFS(vfs) {
    return vfs.getFilenames(".", true)
        .sort()
        .map(path => ({
            path,
            data: vfs.readFile(path)
        }));
}

function addFiles(vfs, files) {
    for (const file of files) {
        const path = vfs.normalize(file.path);
        const parent = vfs.parentPath(path);

        vfs.createDirectory(parent);
        vfs.writeFile(path, file.data);
    }
}

export class AuthorVFS {
    constructor() {
        this.fs = new VFS();
        this.bookRoot = ".";
    }

    async loadSampleFiles() {
        return Promise.all(
            SAMPLE_BOOK_FILES.map(async name => {
                const path = `using-klee-author/${name}`;
                const url = new URL(path, document.baseURI);

                const response = await fetch(url, {
                    cache: "no-store"
                });

                if (!response.ok) {
                    throw new Error(
                        `Failed to load ${path}: ${response.status}`
                    );
                }

                return {
                    path,
                    data: new Uint8Array(
                        await response.arrayBuffer()
                    )
                };
            })
        );
    }

    async initialize() {
        const savedFiles = await load("authorFS");

        if (savedFiles !== undefined) {
            addFiles(this.fs, savedFiles);
        } else {
            const sampleFiles = await this.loadSampleFiles();
            addFiles(this.fs, sampleFiles);
            await this.save();
        }
    }

    async revertSampleBook() {
        const sampleFiles = await this.loadSampleFiles();
        const sampleRoot = "using-klee-author";

        if (this.fs.exists(sampleRoot)) {
            const files = this.fs.getFilenames(sampleRoot, true);

            for (const path of files) {
                this.fs.deleteFile(path);
            }

            const directories = this.fs
                .getDirectoryNames(sampleRoot, true)
                .sort((a, b) => b.length - a.length);

            for (const path of directories) {
                this.fs.deleteDirectory(path);
            }

            this.fs.deleteDirectory(sampleRoot);
        }

        addFiles(this.fs, sampleFiles);
        await this.save();
    }

    getTree() {
        return this.fs.getTree();
    }

    resolveBookPath(path) {
        const resolved = this.fs.normalize(
            this.bookRoot === "."
                ? path
                : `${this.bookRoot}/${path}`
        );

        if (
            this.bookRoot !== "." &&
            resolved !== this.bookRoot &&
            !resolved.startsWith(`${this.bookRoot}/`)
        ) {
            throw new Error(`Path is outside the open book: ${path}`);
        }

        return resolved;
    }

    openBook(path) {
        this.bookRoot = this.fs.normalize(path);
        this.fs.requireDirectory(this.bookRoot);

        return this.getBookFileTree();
    }

    getBookFileTree() {
        const tree = this.fs.getTree(this.bookRoot);

        const makeRelative = node => {
            if (this.bookRoot !== ".") {
                node.path = node.path === this.bookRoot
                    ? "."
                    : node.path.slice(this.bookRoot.length + 1);
            }

            for (const child of node.children ?? []) {
                makeRelative(child);
            }
        };

        makeRelative(tree);
        return tree;
    }

    readBookFile(path) {
        return this.fs.readFile(this.resolveBookPath(path));
    }

    readBookText(path) {
        return new TextDecoder().decode(
            this.readBookFile(path)
        );
    }

    async writeBookFile(path, contents) {
        this.fs.writeFile(
            this.resolveBookPath(path),
            new TextEncoder().encode(contents)
        );

        await this.save();
    }

    getFiles() {
        return filesFromVFS(this.fs);
    }

    async save() {
        await save("authorFS", this.getFiles());
    }

    async writeFile(path, data) {
        this.fs.writeFile(path, data);
        await this.save();
    }

    async createDirectory(path) {
        this.fs.createDirectory(path);
        await this.save();
    }

    async deleteFile(path) {
        this.fs.deleteFile(path);
        await this.save();
    }

    async deleteDirectory(path) {
        const files = this.fs.getFilenames(path, true);

        for (const file of files) {
            this.fs.deleteFile(file);
        }

        const directories = this.fs
            .getDirectoryNames(path, true)
            .sort((a, b) => b.length - a.length);

        for (const directory of directories) {
            this.fs.deleteDirectory(directory);
        }

        this.fs.deleteDirectory(path);
        await this.save();
    }

    async renamePath(oldPath, newPath) {
        this.fs.rename(oldPath, newPath);
        await this.save();
    }

    readFile(path) {
        return this.fs.readFile(path);
    }

    // Keep the name used by existing callers.
    get vfs() {
        return this.fs;
    }
}