const ROOT = ".";

const FILE_MODE = 0o666;
const DIRECTORY_MODE = 0o777;

const ZIP_CRC_TABLE = (() => {
    const table = new Uint32Array(256);

    for (let i = 0; i < 256; i++) {
        let value = i;

        for (let bit = 0; bit < 8; bit++) {
            value = value & 1
                ? 0xedb88320 ^ (value >>> 1)
                : value >>> 1;
        }

        table[i] = value >>> 0;
    }

    return table;
})();

function zipCRC32(data) {
    let crc = 0xffffffff;

    for (const byte of data) {
        crc = ZIP_CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    }

    return (crc ^ 0xffffffff) >>> 0;
}

function zip16(value) {
    const bytes = new Uint8Array(2);
    new DataView(bytes.buffer).setUint16(0, value, true);
    return bytes;
}

function zip32(value) {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0, value, true);
    return bytes;
}

function zipJoin(parts) {
    const length = parts.reduce(
        (total, part) => total + part.length,
        0
    );

    const result = new Uint8Array(length);
    let offset = 0;

    for (const part of parts) {
        result.set(part, offset);
        offset += part.length;
    }

    return result;
}

function zipTimestamp(timestamp = new Date()) {
    const year = Math.max(1980, timestamp.getFullYear());

    const time =
        (timestamp.getHours() << 11) |
        (timestamp.getMinutes() << 5) |
        (timestamp.getSeconds() >> 1);

    const date =
        ((year - 1980) << 9) |
        ((timestamp.getMonth() + 1) << 5) |
        timestamp.getDate();

    return { time, date };
}

function now() {
    return BigInt(Date.now()) * 1_000_000n;
}

function copyData(data) {
    if (data instanceof Uint8Array) {
        return new Uint8Array(data);
    }

    if (data instanceof ArrayBuffer) {
        return new Uint8Array(data.slice(0));
    }

    return new TextEncoder().encode(String(data));
}

export class VFS {
    constructor() {
        this.entries = new Map();

        const timestamp = now();

        this.entries.set(ROOT, {
            type: "directory",
            mode: DIRECTORY_MODE,
            uid: 0,
            gid: 0,
            nlink: 2,
            atime: timestamp,
            mtime: timestamp,
            ctime: timestamp
        });
    }

    // Convert a path to a normalized path relative to the VFS root.
    normalize(path) {
        if (typeof path !== "string" || path.includes("\0")) {
            throw new Error("Invalid path.");
        }

        const parts = [];

        for (const part of path.replaceAll("\\", "/").split("/")) {
            if (!part || part === ".") continue;

            if (part === "..") {
                if (parts.length) parts.pop();
                continue;
            }

            parts.push(part);
        }

        return parts.length ? parts.join("/") : ROOT;
    }

    parentPath(path) {
        const index = path.lastIndexOf("/");

        return index === -1 ? ROOT : path.slice(0, index);
    }

    basename(path) {
        return path === ROOT ? "" : path.slice(path.lastIndexOf("/") + 1);
    }

    getEntry(path) {
        return this.entries.get(this.normalize(path));
    }

    requireEntry(path) {
        const normalized = this.normalize(path);
        const entry = this.entries.get(normalized);

        if (!entry) {
            throw new Error(`No such file or directory: ${path}`);
        }

        return entry;
    }

    requireDirectory(path) {
        const entry = this.requireEntry(path);

        if (entry.type !== "directory") {
            throw new Error(`Not a directory: ${path}`);
        }

        return entry;
    }

    requireParent(path) {
        const parent = this.parentPath(path);
        this.requireDirectory(parent);
        return parent;
    }

    touchDirectory(path) {
        const entry = this.requireDirectory(path);
        const timestamp = now();

        entry.mtime = timestamp;
        entry.ctime = timestamp;
    }

    // Read a file and update its access time.
    readFile(path) {
        const normalized = this.normalize(path);
        const entry = this.requireEntry(normalized);

        if (entry.type !== "file") {
            throw new Error(`Not a regular file: ${path}`);
        }

        entry.atime = now();

        return new Uint8Array(entry.data);
    }

    // Write a file. Its parent directory must already exist.
    writeFile(path, data, mode = FILE_MODE) {
        const normalized = this.normalize(path);

        if (normalized === ROOT) {
            throw new Error("Cannot write to the filesystem root.");
        }

        const parent = this.requireParent(normalized);
        const existing = this.entries.get(normalized);
        const timestamp = now();

        if (existing && existing.type !== "file") {
            throw new Error(`Is a directory: ${path}`);
        }

        if (existing) {
            existing.data = copyData(data);
            existing.mtime = timestamp;
            existing.ctime = timestamp;
        } else {
            this.entries.set(normalized, {
                type: "file",
                data: copyData(data),
                mode,
                uid: 0,
                gid: 0,
                nlink: 1,
                atime: timestamp,
                mtime: timestamp,
                ctime: timestamp
            });
        }

        this.touchDirectory(parent);
    }

    fileExists(path) {
        const entry = this.entries.get(this.normalize(path));
        return entry?.type === "file";
    }

    exists(path) {
        return this.entries.has(this.normalize(path));
    }

    // Create one directory. Its parent must already exist.
    mkdir(path, mode = DIRECTORY_MODE) {
        const normalized = this.normalize(path);

        if (normalized === ROOT) {
            throw new Error("File exists: .");
        }

        if (this.entries.has(normalized)) {
            throw new Error(`File exists: ${path}`);
        }

        const parent = this.requireParent(normalized);
        const timestamp = now();

        this.entries.set(normalized, {
            type: "directory",
            mode,
            uid: 0,
            gid: 0,
            nlink: 2,
            atime: timestamp,
            mtime: timestamp,
            ctime: timestamp
        });

        this.touchDirectory(parent);
    }

    // Recursive directory creation, equivalent to mkdir -p.
    createDirectory(path) {
        const normalized = this.normalize(path);

        if (normalized === ROOT) return;

        const parts = normalized.split("/");
        let current = ROOT;

        for (const part of parts) {
            current = current === ROOT ? part : `${current}/${part}`;

            const existing = this.entries.get(current);

            if (existing) {
                if (existing.type !== "directory") {
                    throw new Error(`Not a directory: ${current}`);
                }
            } else {
                this.mkdir(current);
            }
        }
    }

    deleteFile(path) {
        const normalized = this.normalize(path);

        if (normalized === ROOT) {
            throw new Error("Cannot delete the filesystem root.");
        }

        const entry = this.requireEntry(normalized);

        if (entry.type !== "file") {
            throw new Error(`Not a regular file: ${path}`);
        }

        this.entries.delete(normalized);
        this.touchDirectory(this.parentPath(normalized));
    }

    deleteDirectory(path) {
        const normalized = this.normalize(path);

        if (normalized === ROOT) {
            throw new Error("Cannot delete the filesystem root.");
        }

        this.requireDirectory(normalized);

        const prefix = `${normalized}/`;

        for (const key of this.entries.keys()) {
            if (key.startsWith(prefix)) {
                throw new Error(`Directory not empty: ${path}`);
            }
        }

        this.entries.delete(normalized);
        this.touchDirectory(this.parentPath(normalized));
    }

    getFilenames(directory, recursive = false) {
        const normalized = this.normalize(directory);
        this.requireDirectory(normalized);

        const prefix = normalized === ROOT ? "" : `${normalized}/`;
        const result = [];

        for (const [path, entry] of this.entries) {
            if (entry.type !== "file" || !path.startsWith(prefix)) {
                continue;
            }

            const remainder = path.slice(prefix.length);

            if (recursive || !remainder.includes("/")) {
                result.push(path);
            }
        }

        return result;
    }

    getDirectoryNames(directory, recursive = false) {
        const normalized = this.normalize(directory);
        this.requireDirectory(normalized);

        const prefix = normalized === ROOT ? "" : `${normalized}/`;
        const result = [];

        for (const [path, entry] of this.entries) {
            if (entry.type !== "directory" || path === ROOT ||
                !path.startsWith(prefix)) {
                continue;
            }

            const remainder = path.slice(prefix.length);

            if (recursive || !remainder.includes("/")) {
                result.push(path);
            }
        }

        return result;
    }

    getTree(directory = ROOT) {
        const normalized = this.normalize(directory);
        const entry = this.requireDirectory(normalized);

        const directories = this.getDirectoryNames(normalized);
        const files = this.getFilenames(normalized);

        directories.sort();
        files.sort();

        return {
            type: "folder",
            name: this.basename(normalized),
            path: normalized,
            children: [
                ...directories.map(path => this.getTree(path)),
                ...files.map(path => ({
                    type: "file",
                    name: this.basename(path),
                    path
                }))
            ]
        };
    }

    // Rename a file or directory. The destination must not exist.
    rename(oldPath, newPath) {
        const oldName = this.normalize(oldPath);
        const newName = this.normalize(newPath);

        if (oldName === ROOT || newName === ROOT) {
            throw new Error("Cannot rename the filesystem root.");
        }

        if (!this.entries.has(oldName)) {
            throw new Error(`No such file or directory: ${oldPath}`);
        }

        if (this.entries.has(newName)) {
            throw new Error(`File exists: ${newPath}`);
        }

        const oldEntry = this.entries.get(oldName);
        const newParent = this.requireParent(newName);

        if (oldEntry.type === "directory" &&
            newName.startsWith(`${oldName}/`)) {
            throw new Error("Cannot move a directory inside itself.");
        }

        const prefix = `${oldName}/`;
        const moving = [];

        for (const [path, entry] of this.entries) {
            if (path === oldName || path.startsWith(prefix)) {
                moving.push([path, entry]);
            }
        }

        for (const [path] of moving) {
            this.entries.delete(path);
        }

        for (const [path, entry] of moving) {
            const suffix = path.slice(oldName.length);
            this.entries.set(newName + suffix, entry);
        }

        const timestamp = now();
        oldEntry.ctime = timestamp;

        this.touchDirectory(this.parentPath(oldName));
        this.touchDirectory(newParent);
    }

    // Return a copy of a subtree as an independent VFS.
    copySubtree(directory) {
        const normalized = this.normalize(directory);
        this.requireDirectory(normalized);

        const result = new VFS();
        result.entries.clear();

        const prefix = normalized === ROOT ? "" : `${normalized}/`;

        for (const [path, entry] of this.entries) {
            if (path !== normalized && !path.startsWith(prefix)) {
                continue;
            }

            const newPath = path === normalized
                ? ROOT
                : path.slice(prefix.length);

            const copy = { ...entry };

            if (entry.type === "file") {
                copy.data = new Uint8Array(entry.data);
            }

            result.entries.set(newPath, copy);
        }

        return result;
    }

    // Return metadata for a file or directory.
    stat(path) {
        const entry = this.requireEntry(path);

        return {
            type: entry.type,
            mode: entry.mode,
            uid: entry.uid,
            gid: entry.gid,
            nlink: entry.nlink,
            size: entry.type === "file" ? entry.data.length : 0,
            atime: entry.atime,
            mtime: entry.mtime,
            ctime: entry.ctime
        };
    }

    modTime(path) {
        return this.requireEntry(path).mtime.toString();
    }

    // Create a ZIP archive containing all files in a directory.
    zipDirectory(directory) {
        const normalized = this.normalize(directory);
        this.requireDirectory(normalized);

        const filenames = this.getFilenames(normalized, true);
        filenames.sort();

        if (filenames.length > 0xffff) {
            throw new Error("Too many files for a ZIP32 archive.");
        }

        const encoder = new TextEncoder();
        const localRecords = [];
        const centralRecords = [];

        let offset = 0;

        for (const filepath of filenames) {
            const name = normalized === ROOT
                ? filepath
                : filepath.slice(normalized.length + 1);

            const nameBytes = encoder.encode(name);
            const data = this.readFile(filepath);

            if (
                nameBytes.length > 0xffff ||
                data.length > 0xffffffff
            ) {
                throw new Error(`File too large for ZIP32: ${filepath}`);
            }

            const crc = zipCRC32(data);
            const { time, date } = zipTimestamp();

            const localHeader = zipJoin([
                zip32(0x04034b50),
                zip16(20),
                zip16(0x0800), // UTF-8 filenames
                zip16(0),      // Stored, no compression
                zip16(time),
                zip16(date),
                zip32(crc),
                zip32(data.length),
                zip32(data.length),
                zip16(nameBytes.length),
                zip16(0),
                nameBytes
            ]);

            localRecords.push(localHeader, data);

            const centralHeader = zipJoin([
                zip32(0x02014b50),
                zip16(20),
                zip16(20),
                zip16(0x0800),
                zip16(0),
                zip16(time),
                zip16(date),
                zip32(crc),
                zip32(data.length),
                zip32(data.length),
                zip16(nameBytes.length),
                zip16(0),
                zip16(0),
                zip16(0),
                zip16(0),
                zip32(0),
                zip32(offset),
                nameBytes
            ]);

            centralRecords.push(centralHeader);

            offset += localHeader.length + data.length;

            if (offset > 0xffffffff) {
                throw new Error("ZIP archive exceeds the ZIP32 size limit.");
            }
        }

        const centralDirectory = zipJoin(centralRecords);
        const centralOffset = offset;

        if (
            centralDirectory.length > 0xffffffff ||
            centralOffset + centralDirectory.length > 0xffffffff
        ) {
            throw new Error("ZIP archive exceeds the ZIP32 size limit.");
        }

        const endRecord = zipJoin([
            zip32(0x06054b50),
            zip16(0),
            zip16(0),
            zip16(filenames.length),
            zip16(filenames.length),
            zip32(centralDirectory.length),
            zip32(centralOffset),
            zip16(0)
        ]);

        return zipJoin([
            ...localRecords,
            centralDirectory,
            endRecord
        ]);
    }
}