import { PfBook, parseContents } from "./klee-book.js";
import "./klee-writer.js";
import "./assets/file-menu.js";
import { FileManager } from "./assets/file-manager.js";
import { AuthorVFS } from "./assets/author-vfs.js";
import { makeAuthorFileExtractor } from "./assets/files.js";
import {
    load,
    save
} from "./assets/author-storage.js";
import "./klee-text.js";
import {
    classifyFile,
    decodeFileText,
    displayFile
} from "./assets/file-viewer.js";
import "./assets/publish.js";
import {
    makeBookExport,
    downloadBookExport
} from "./assets/book-export.js";
import { publishBookToGitHub } from "./assets/github-publisher.js";

class PfAuthor extends PfBook {
    constructor() {
        super();

        this.vfs = new AuthorVFS();
        this.fileManager = null;

        this.addEventListener("file-open", event => {
            this.openFile(event.detail.path, event.detail.data);
        });

        this.addEventListener("publish-action", event => {
            event.detail.promise = this.publishBook(event.detail);
        });
    }

    async connectedCallback() {
        await this.vfs.initialize();

        this.bookRoot = await load("openBook") ?? "using-klee-author";
        this.vfs.openBook(this.bookRoot);

        this.initializeBook(this.vfs.readBookText("Contents.md"));
        
        this.addUnusedPages();
        this.applyTheme();
        this.render();
        await this.showInitialPage();

        window.addEventListener("hashchange", () => {
            this.showPage(location.hash.slice(1));
        });
    }

    addUnusedPages() {
        const usedFiles = new Set(
            this.contents.flatMap(section =>
                section.pages.map(page => page.filename)
            )
        );

        const tree = this.vfs.getBookFileTree();

        const unusedPages = tree.children
            .filter(file =>
                file.type === "file" &&
                file.name.endsWith(".md") &&
                !usedFiles.has(file.name)
            )
            .map(file => ({
                title: file.name.slice(0, -3).replace(/-/g, " "),
                filename: file.name,
                hash: file.name.slice(0, -3).toLowerCase()
            }));

        if (unusedPages.length > 0) {
            this.contents.push({
                title: "Unused pages",
                pages: unusedPages
            });
        }
    }

    get pageElementName() {
        return "klee-writer";
    }

    async loadText(src) {
        return this.vfs.readBookText("Contents.md");
    }

    pageSrc(page) {
        return `bookfs:${page.filename}`;
    }

    async openBook(path) {
        path = path.replace(/^\.\//, "");

        this.vfs.openBook(path);
        this.bookRoot = path;

        const parsed = parseContents(
            this.vfs.readBookText("Contents.md")
        );

        this.header = parsed.header;
        this.bookTitle = parsed.bookTitle;
        this.contents = parsed.sections;

        const usedFiles = new Set(
            this.contents.flatMap(section =>
                section.pages.map(page => page.filename)
            )
        );

        const tree = this.vfs.getBookFileTree();

        const unusedPages = tree.children
            .filter(file =>
                file.type === "file" &&
                file.name.endsWith(".md") &&
                !usedFiles.has(file.name)
            )
            .map(file => ({
                title: file.name.slice(0, -3).replace(/-/g, " "),
                filename: file.name,
                hash: file.name.slice(0, -3).toLowerCase()
            }));

        if (unusedPages.length > 0) {
            this.contents.push({
                title: "Unused pages",
                pages: unusedPages
            });
        }

        const firstPage = this.contents[0]?.pages[0];

        if (firstPage) {
            if (location.hash !== `#${firstPage.hash}`) {
                location.hash = firstPage.hash;
            }

            this.render();
            await this.showPage(firstPage.hash);
        } else {
            this.render();
        }

        window.scrollTo(0, 0);

        await save("openBook", this.bookRoot);
    }

    async showPage(hash) {
        const writer = this.querySelector("klee-writer");
        const navigation = this.querySelector(".page-navigation");
        const fileView = this.getFileView();
        fileView.label.hidden = true;
        fileView.container.hidden = true;
        navigation.hidden = false;
        writer.classList.remove("standalone-markdown");
        writer.hidden = false;

        writer.fileExtractor =
            makeAuthorFileExtractor(this.vfs, this.bookRoot);

        writer.readBookFile = path =>
            this.vfs.readBookText(path);

        writer.writeBookFile = (path, contents) =>
            this.vfs.writeBookFile(path, contents);

        await super.showPage(hash);

    }

    async openFile(path, data) {
        const info = classifyFile(path, data);

        if (info.type === "text" && info.highlighting === "markdown") {
            const bookPrefix = `${this.bookRoot.replace(/\/+$/, "")}/`;

            const normalizedPath = path.replace(/^\.\//, "");

            const filename = normalizedPath.startsWith(bookPrefix)
                ? normalizedPath.slice(bookPrefix.length)
                : normalizedPath;

            const page = this.contents
                .flatMap(section => section.pages)
                .find(page => page.filename === filename);

            if (page) {
                await this.showPage(page.hash);
                return;
            }

            this.showStandaloneMarkdown(path, data);
            return;
        }

        await this.showOtherFile(path, data);
    }

    showStandaloneMarkdown(path, data) {
        const writer = this.querySelector("klee-writer");
        const navigation = this.querySelector(".page-navigation");
        const fileView = this.getFileView();
        fileView.label.textContent = path.split("/").pop();
        fileView.label.hidden = false;

        fileView.container.hidden = true;
        navigation.hidden = true;

        writer.hidden = false;
        writer.fileExtractor = makeAuthorFileExtractor(this.vfs, this.bookRoot);
        writer.classList.add("standalone-markdown");
        writer.removeAttribute("title");
        writer.setContent(
            decodeFileText(data),
            async markdown => {
                await this.vfs.writeFile(
                    path,
                    new TextEncoder().encode(markdown)
                );
            }
        );
    }

    async showOtherFile(path, data) {
        const writer = this.querySelector("klee-writer");
        const navigation = this.querySelector(".page-navigation");
        const fileView = this.getFileView();
        fileView.label.textContent = path.split("/").pop();
        fileView.label.hidden = false;

        writer.hidden = true;
        navigation.hidden = true;
        fileView.container.hidden = false;

        if (this.fileViewImageURL) {
            URL.revokeObjectURL(this.fileViewImageURL);
            this.fileViewImageURL = null;
        }

        const result = await displayFile({
            path,
            data,
            text: fileView.text,
            image: fileView.image,
            emptyState: fileView.emptyState,
            emptyMessage: fileView.emptyMessage
        });

        this.fileViewImageURL = result.imageURL;

        const text = fileView.text;
        text.lineNumbersEnabled = result.info.lineNumbers ?? false;
        text.wrap = result.info.wrap ? "soft" : "off";
        text.oninput = null;

        if (result.info.type === "text" && result.info.editable) {
            text.oninput = async () => {
                await this.vfs.writeFile(
                    path,
                    new TextEncoder().encode(text.value)
                );
            };
        }

        this.fileViewImageURL = result.imageURL;
    }

    getFileView() {
        if (this.fileView) {
            return this.fileView;
        }

        const main = this.querySelector(".book-main");

        const label = document.createElement("div");
        label.className = "file-view-label";
        label.hidden = true;

        const container = document.createElement("div");
        container.className = "author-file-view";
        container.hidden = true;

        const text = document.createElement("klee-text");
        const image = document.createElement("img");

        image.alt = "";

        const emptyState = document.createElement("div");
        emptyState.className = "author-file-empty";

        const emptyMessage = document.createElement("p");

        emptyState.append(emptyMessage);
        container.append(text, image, emptyState);
        main.append(label, container);

        this.fileView = {
            container,
            label,
            text,
            image,
            emptyState,
            emptyMessage
        };

        return this.fileView;
    }

    renderHeaderExtras(controls, themeToggle) {
        controls.classList.add("author-header-controls");

        const size = parseFloat(
            getComputedStyle(themeToggle).height
        );

        const filesMenu = document.createElement("klee-file-menu");
        filesMenu.setAttribute("size", String(size));
        filesMenu.projectName = "Files";

        const booksMenu = document.createElement("klee-menu");

        booksMenu.configure({
            label: "Books",
            icon: `
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                        d="M12 6.5C9.5 4.5 6 4 2.5 5v14
                        c3.5-1 7-.5 9.5 1.5
                        c2.5-2 6-2.5 9.5-1.5V5
                        c-3.5-1-7-.5-9.5 1.5Z"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linejoin="round"
                    />
                    <path
                        d="M12 6.5v14"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                    />
                </svg>
            `,
            items: [
                "Open folder as book",
                "Publish book",
                "Download book",
                "Revert manual",
            ],
            size
        });

        const files = document.createElement("klee-files");
        this.appendChild(files);

        this.fileManager = new FileManager(
            files,
            {
                getTree: () => this.vfs.getTree(),
                readFile: path => this.vfs.readFile(path),
                writeFile: (path, data) => this.vfs.writeFile(path, data),
                createDirectory: path => this.vfs.createDirectory(path),
                renamePath: (oldPath, newPath) =>
                    this.vfs.renamePath(oldPath, newPath),
                deleteFile: path => this.vfs.deleteFile(path),
                deleteDirectory: path => {
                    for (const name of this.vfs.getDirectoryNames(path)) {
                        this.vfs.deleteDirectory(`${path}/${name}`);
                    }

                    for (const name of this.vfs.getFilenames(path)) {
                        this.vfs.deleteFile(`${path}/${name}`);
                    }

                    this.vfs.deleteDirectory(path);
                },
                revertFile: path => this.vfs.revertFile(path),
                zipDirectory: path => this.vfs.zipDirectory(path),
                openBook: path => this.openBook(path)
            },
            {
                openPaths: paths => {
                    for (const path of paths) {
                        try {
                            const data = this.vfs.readFile(path);

                            this.dispatchEvent(new CustomEvent("file-open", {
                                detail: { path, data },
                                bubbles: true,
                                composed: true
                            }));
                        } catch (error) {
                            console.error(`Failed to open ${path}:`, error);
                        }
                    }
                },
                openBook: path => this.openBook(path)
            }
        );

        filesMenu.addEventListener("menu-select", event => {
            this.fileManager.open(event.detail.toLowerCase());
        });

        booksMenu.addEventListener("menu-select", async event => {
            try {
                switch (event.detail) {
                    case "Open folder as book":
                        this.fileManager.open("open-book");
                        break;
                    case "Revert manual": {
                        const refresh =
                            this.bookRoot === "using-klee-author";

                        await this.vfs.revertSampleBook();

                        if (refresh) {
                            await this.openBook(this.bookRoot);
                        }

                        break;
                    }
                    case "Publish book":
                        await this.publisher.open({
                            bookRoot: this.bookRoot,
                            bookTitle: this.bookTitle
                        });
                        break;
                    case "Download book":
                        await this.downloadBook();
                        break;
                }
            } catch (error) {
                console.error("Books menu operation failed:", error);
                alert(error.message);
            }
        });

        controls.append(filesMenu, booksMenu, themeToggle);

        const publisher = document.createElement("klee-publish");
        this.appendChild(publisher);
        this.publisher = publisher;
    }
    
    async publishBook({ destination, directory }) {
        const files = await makeBookExport(this.bookTitle, this.vfs);

        return publishBookToGitHub({
            destination,
            directory,
            files
        });
    }

    async downloadBook() {
        const directory = this.slugifyBookDirectory(this.bookTitle);
        const files = await makeBookExport(this.bookTitle);

        await downloadBookExport(files, directory);
    }

    slugifyBookDirectory(value) {
        return value
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "book";
    }
}

customElements.define("klee-author", PfAuthor);