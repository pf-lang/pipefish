import { VFS } from "./vfs.js";
import {
    load,
    save
} from "./author-storage.js";

const SAMPLE_BOOK_FILES = [
    "Contents.md",
    "Flags.md",
    "Initializing-pf-components.md",
    "Introduction.md",
    "Markdown.md",
    "The-Books-menu.md",
    "The-pf-components.md",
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
        this.persistenceInstalled = false;
    }

    async loadSampleFiles() {
        return Promise.all(
            SAMPLE_BOOK_FILES.map(async name => {
                const path = `using-pf-author/${name}`;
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

        this.installPersistence();
    }

    installPersistence() {
        if (this.persistenceInstalled) {
            return;
        }

        this.persistenceInstalled = true;

        window.addEventListener("pipefish-book-file-written", event => {
            try {
                const { path, contents } = event.detail;

                const authorPath = this.bookRoot === "."
                    ? path
                    : `${this.bookRoot}/${path}`;

                const normalized = this.fs.normalize(authorPath);

                this.fs.createDirectory(
                    this.fs.parentPath(normalized)
                );

                this.fs.writeFile(
                    normalized,
                    new TextEncoder().encode(contents)
                );

                this.save().catch(error => {
                    console.error(
                        "Failed to persist author files:",
                        error
                    );
                });
            } catch (error) {
                console.error(
                    "Failed to update author files after book write:",
                    error
                );
            }
        });
    }

    async revertSampleBook() {
        const sampleFiles = await this.loadSampleFiles();
        const sampleRoot = "using-pf-author";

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

    openBook(path) {
        this.bookRoot = this.fs.normalize(path);

        const bookFS = this.fs.copySubtree(this.bookRoot);
        const result = window.pipefishOpenBook({
            directories: bookFS.getDirectoryNames(".", true),
            files: filesFromVFS(bookFS)
        });

        if (!result?.ok) {
            throw new Error(
                result?.error ?? `Failed to open book: ${path}`
            );
        }

        return result.tree;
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