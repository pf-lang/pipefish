import "./pf-reader.js";
import { FileManager } from "./assets/file-manager.js";
import "./assets/file-menu.js";
import { setFlags } from "./assets/flags.js";

class PipefishEditor extends HTMLElement {
    constructor() {
        super();

        const shadow = this.attachShadow({ mode: "open" });

        const style = document.createElement("link");
        style.rel = "stylesheet";
        style.href = new URL("./assets/pf-editor.css", import.meta.url);

        const editor = document.createElement("div");
        editor.classList.add("editor");

        const logo = document.createElement("img");
        logo.classList.add("logo");
        logo.src = new URL("./assets/icon.ico", import.meta.url).href;
        logo.alt = "";

        const projectMenu = document.createElement("pf-file-menu");
        projectMenu.setAttribute("size", "28");

        const controls = document.createElement("div");
        controls.classList.add("top-controls");

        const minimize = document.createElement("button");
        minimize.classList.add("top-control", "minimize");
        minimize.innerHTML = `
            <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 3h8M4 11l4-4 4 4"
                    fill="none"
                    stroke="currentColor"
                    stroke-opacity=".8"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"/>
            </svg>
        `;
        minimize.setAttribute("aria-label", "Minimize");

        controls.append(logo, projectMenu, minimize);

        const reader = document.createElement("pf-reader");
        reader.text.editable = true;

        const files = document.createElement("pf-files");

        const manager = new FileManager(files, null, {
            openPaths: paths => this.reader.openPaths(paths),

            renamePaths: async (oldPath, newPath) => {
                const oldPrefix = oldPath + "/";

                const renamed = path =>
                    path === oldPath
                        ? newPath
                        : path.startsWith(oldPrefix)
                            ? newPath + path.slice(oldPath.length)
                            : path;

                for (const file of this.reader.files) {
                    file.path = renamed(file.path);
                }

                this.reader.currentFile =
                    renamed(this.reader.currentFile);

                this.reader.makeTabs();

                if (this.reader.currentFile) {
                    await this.reader.selectFile(this.reader.currentFile);
                }
            },

            removePaths: paths => this.reader.removePaths(paths),

            revertFile: async (target, type) => {
                const revert = path => this.service.revertFile(path);

                if (type === "file") {
                    await revert(target);
                    return;
                }

                const collect = (node, paths = []) => {
                    if (node.type === "file") {
                        paths.push(node.path);
                    } else {
                        for (const child of node.children || []) {
                            collect(child, paths);
                        }
                    }

                    return paths;
                };

                const tree = this.vfs.getTree(target);

                for (const path of collect(tree)) {
                    await revert(path);
                }
            },

            revertPaths: async (target, type) => {
                const affectsPath = path => type === "file"
                    ? path === target
                    : target === "." ||
                        path === target ||
                        path.startsWith(target + "/");

                const currentPath = this.reader.currentFile;
                const removedPaths = [];

                for (const file of this.reader.files) {
                    if (!affectsPath(file.path)) {
                        continue;
                    }

                    try {
                        file.data = this.vfs.readFile(file.path);
                    } catch {
                        removedPaths.push(file.path);
                    }
                }

                if (removedPaths.length) {
                    await this.reader.removePaths(removedPaths);
                }

                if (
                    currentPath &&
                    affectsPath(currentPath) &&
                    !removedPaths.includes(currentPath)
                ) {
                    await this.reader.selectFile(currentPath);
                }
            },

            zipDirectory: path => window.pipefishZipDirectory(path)
        });

        projectMenu.addEventListener("menu-select", event => {
            manager.open(event.detail.toLowerCase());
        });

        editor.append(reader);
        shadow.append(style, controls, editor, files);

        this.vfs = null;
        this.reader = reader;
        this.ready = reader.ready;
        this.editor = editor;
        this.menu = projectMenu;
        this.files = files;
        this.fileManager = manager;
        this.minimizeButton = minimize;
        this.initialization = null;

        minimize.addEventListener("click", () => {
            this.setMinimized(
                !this.editor.classList.contains("minimized")
            );
        });

        reader.addEventListener("input", async () => {
            const path = this.reader.currentFile;

            if (!path) {
                return;
            }

            const source = this.reader.text.value;
            const bytes = new TextEncoder().encode(source);

            const file = this.reader.files.find(
                file => file.path === path
            );

            if (file) {
                file.data = bytes;
            }

            this.vfs.writeFile(path, bytes);

            this.dispatchEvent(new CustomEvent("change"));
        });

        reader.addEventListener("tabschange", () => {
            this.updateScrollbar();
        });

        this.reader.addEventListener("displaychange", event => {
            const info = event.detail;

            this.reader.text.editable = info.editable;
            this.reader.text.wrap = info.wrap ? "soft" : "off";

            this.classList.toggle("image-view", info.type === "image");

        });
        
    }

    setMinimized(minimized) {
        this.editor.classList.toggle("minimized", minimized);
        this.classList.toggle("minimized", minimized);

        this.minimizeButton.setAttribute(
            "aria-label",
            minimized ? "Maximize" : "Minimize"
        );

        this.dispatchEvent(
            new CustomEvent(
                minimized ? "minimize" : "maximize",
                {
                    bubbles: true,
                    composed: true
                }
            )
        );
    }

    connectedCallback() {
        this.updateScrollbar();
    }

    updateScrollbar() {
        this.classList.toggle(
            "no-open-files",
            this.reader.files.length === 0
        );
    }

    get value() {
        return this.reader.text.value;
    }

    set value(value) {
        this.reader.text.value = String(value ?? "");
    }

    async initialize(source, flags) {
        this.initialization = (async () => {
            setFlags(this, flags);
            this.setMinimized(!!this.flags.minimize)

            await this.ready;

            const firstLine = source.trim().split(/\r?\n/, 1)[0].trim();

            this.menu.projectName = firstLine.startsWith("./")
                ? firstLine.replace(/\/+$/, "").split("/").pop()
                : "⋮";

            await this.reader.initialize(source, this.flags);
        })();

        return this.initialization;
    }

    async build(fileExtractor) {
        await this.ready;

        if (!this.initialization) {
            await this.initialize(this.textContent);
        } else {
            await this.initialization;
        }

        if (!this.vfs) {
            throw new Error("The editor has not been given a VFS.");
        }

        this.fileManager.vfs = this.vfs;

        const bytes = await this.reader.build(fileExtractor);

        if (!this.hasAttribute("managed")) {
            await window.pipefishCompile(this.reader.files);
        }

        return bytes;
    }

    async display(source) {
        await this.ready;

        await this.reader.display(
            new TextEncoder().encode(source)
        );
    }
}

customElements.define("pf-editor", PipefishEditor);