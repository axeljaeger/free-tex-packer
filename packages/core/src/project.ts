import { applyPackOptionsDefaults, type PackOptions } from './packOptions';

/** Version of the `.ftpp` project format this code writes. */
export const PROJECT_FORMAT_VERSION = 1;

/**
 * A saved project (`.ftpp`, JSON). Image paths are what the desktop app stored:
 * absolute or relative file system paths.
 */
export interface ProjectFile {
    /** Format version; projects without it are from before versioning and count as 0. */
    formatVersion: typeof PROJECT_FORMAT_VERSION;
    meta: {
        /** Version of the app that saved the project. */
        version: string;
    };
    savePath: string;
    /** Single images added to the project. */
    images: string[];
    /** Folders added to the project; all images in them belong to it. */
    folders: string[];
    packOptions: PackOptions;
}

export class ProjectFormatError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ProjectFormatError';
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringList(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/**
 * Image paths. The Electron app (format 0) stored each image as
 * `{ name, path, folder }`; only the path matters, the name is its file name.
 */
function imageList(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item: unknown) => {
        if (typeof item === 'string') return [item];
        if (isRecord(item) && typeof item['path'] === 'string') return [item['path']];
        return [];
    });
}

/**
 * Reads a project from its JSON text or parsed value, migrating older formats.
 * Format 0 (no `formatVersion`) is what Free texture packer 0.6 and earlier wrote:
 * the same fields, possibly with the removed TinyPNG options, and images as
 * `{ name, path, folder }` objects.
 *
 * @throws {ProjectFormatError} for something that is not a project, or a newer format.
 */
export function parseProject(input: unknown): ProjectFile {
    let data: unknown = input;
    if (typeof input === 'string') {
        try {
            data = JSON.parse(input);
        } catch {
            throw new ProjectFormatError('The project file is not valid JSON.');
        }
    }

    if (!isRecord(data)) {
        throw new ProjectFormatError('The project file does not contain a project.');
    }

    const formatVersion = data['formatVersion'] ?? 0;
    if (typeof formatVersion !== 'number' || !Number.isInteger(formatVersion) || formatVersion < 0) {
        throw new ProjectFormatError(`Unknown project format version: ${String(formatVersion)}`);
    }
    if (formatVersion > PROJECT_FORMAT_VERSION) {
        throw new ProjectFormatError(
            `The project was saved by a newer version (format ${formatVersion}); this version reads up to format ${PROJECT_FORMAT_VERSION}.`,
        );
    }

    const meta = isRecord(data['meta']) ? data['meta'] : {};

    return {
        formatVersion: PROJECT_FORMAT_VERSION,
        meta: { version: typeof meta['version'] === 'string' ? meta['version'] : '' },
        savePath: typeof data['savePath'] === 'string' ? data['savePath'] : '',
        images: imageList(data['images']),
        folders: stringList(data['folders']),
        packOptions: applyPackOptionsDefaults(data['packOptions']),
    };
}

/** Builds a project in the current format. */
export function createProject(
    fields: Omit<ProjectFile, 'formatVersion' | 'meta'> & { appVersion: string },
): ProjectFile {
    const { appVersion, ...rest } = fields;
    return { formatVersion: PROJECT_FORMAT_VERSION, meta: { version: appVersion }, ...rest };
}

/** The JSON text of a project, as the app writes it to disk. */
export function serializeProject(project: ProjectFile): string {
    return JSON.stringify(project, null, 2);
}
