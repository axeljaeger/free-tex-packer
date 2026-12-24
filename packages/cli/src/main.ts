import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { styleText } from 'node:util';
import { createCodecs, type ImageDecoder } from '@free-tex-packer/codecs';
import { nodeWasmProvider } from '@free-tex-packer/codecs/node';
import {
    type AppInfo,
    applyPackOptionsDefaults,
    exporters,
    FALLBACK_FORMATS,
    filters,
    getExporterByType,
    getTextureFormat,
    PackError,
    type PackOptions,
    type ProjectFile,
    ProjectFormatError,
    packers,
    parseProject,
    type TextureCodecs,
    textureFormats,
} from '@free-tex-packer/core';

import packageInfo from '../../../package.json';
import { parseArgs, usage } from './args';
import { collectImages, type InputList } from './inputs';
import { applyOverrides, UsageError } from './options';
import { type OutputFile, type PackImage, packToFiles } from './pack';
import { builtInTemplate } from './templates';

/** What templates write into their headers; the same as the web app, so both produce the same files. */
export const appInfo: AppInfo = {
    displayName: packageInfo.displayName,
    version: packageInfo.version,
    url: packageInfo.url,
};

export interface CliEnvironment {
    cwd: string;
    /** Writes a line to stdout. */
    out(line: string): void;
    /** Writes a line to stderr. */
    err(line: string): void;
    color?: boolean;
    codecs?: TextureCodecs & ImageDecoder;
}

/** A failure that ends the run with a message and exit code 1. */
class CliError extends Error {
    constructor(
        message: string,
        readonly details: readonly string[] = [],
    ) {
        super(message);
        this.name = 'CliError';
    }
}

function describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

/** The text of `--list`. */
export function listing(): string {
    const packerLines = packers.map((packer) => `  ${packer.type}: ${Object.keys(packer.methods).join(', ') || '-'}`);
    return [
        'Exporters (--exporter):',
        ...exporters.map((item) => `  ${item.type}${item.type === 'custom' ? ' (with --custom-template)' : ''}`),
        '',
        'Packers (--packer) and their methods (--packer-method):',
        ...packerLines,
        '',
        `Texture formats (--texture-format): ${textureFormats.map((item) => item.format).join(', ')}`,
        `Fallback formats (--fallback-format): none, ${FALLBACK_FORMATS.join(', ')}`,
        `Filters (--filter): ${filters.map((item) => item.type).join(', ')}`,
    ].join('\n');
}

async function readProject(file: string): Promise<ProjectFile> {
    let text: string;
    try {
        text = await readFile(file, 'utf8');
    } catch (error) {
        throw new CliError(`Cannot read project ${file} (${describe(error)})`);
    }
    try {
        return parseProject(text);
    } catch (error) {
        if (error instanceof ProjectFormatError) throw new CliError(`Invalid project ${file}: ${error.message}`);
        throw error;
    }
}

/** `x.json.mst` → `json`; a template without a second extension writes `.txt`. */
function extensionOfTemplate(file: string): string {
    const parts = path.basename(file).split('.');
    if (parts.length > 1 && parts[parts.length - 1]?.toLowerCase() === 'mst') parts.pop();
    return parts.length > 1 ? (parts.pop() ?? 'txt') : 'txt';
}

/** The template and data file extension of the chosen exporter; sets up the custom one. */
async function exporterTemplate(
    packOptions: PackOptions,
    custom: { template?: string; ext?: string },
    cwd: string,
): Promise<{ template: string; fileExt: string }> {
    const exporter = getExporterByType(packOptions.exporter);
    if (!exporter) throw new CliError(`Unknown exporter ${packOptions.exporter}`);

    if (exporter.type !== 'custom') return { template: builtInTemplate(exporter), fileExt: exporter.fileExt };

    if (!custom.template) {
        throw new CliError('The custom exporter needs its template: --custom-template <file.mst>');
    }
    const file = path.resolve(cwd, custom.template);
    let template: string;
    try {
        template = await readFile(file, 'utf8');
    } catch (error) {
        throw new CliError(`Cannot read template ${custom.template} (${describe(error)})`);
    }
    const fileExt = custom.ext ?? extensionOfTemplate(file);
    // Packing reads trim and rotation from the exporter, as in the app.
    Object.assign(exporter, { content: template, fileExt, allowTrim: true, allowRotation: true });
    return { template, fileExt };
}

async function decodeAll(
    sources: readonly { name: string; path: string }[],
    decoder: ImageDecoder,
): Promise<Record<string, PackImage>> {
    const images: Record<string, PackImage> = {};
    const problems: string[] = [];

    for (const source of sources) {
        try {
            const bytes = new Uint8Array(await readFile(source.path));
            const image = await decoder.decodeImage(bytes);
            const key = createHash('sha256').update(`${image.width}x${image.height}:`).update(image.data).digest('hex');
            images[source.name] = { ...image, key };
        } catch (error) {
            problems.push(`Cannot read image ${source.path} (${describe(error)})`);
        }
    }

    if (problems.length) throw new CliError(problemsTitle(problems.length), problems);
    return images;
}

function problemsTitle(count: number): string {
    return `Cannot start packing, ${count} ${count === 1 ? 'problem' : 'problems'} found:`;
}

/**
 * Runs the CLI and returns the exit code. Prints progress to `out` and
 * failures to `err`; writes no file unless everything succeeded.
 */
export async function run(argv: readonly string[], env: CliEnvironment): Promise<number> {
    const paint = (format: Parameters<typeof styleText>[0], text: string) =>
        env.color ? styleText(format, text) : text;

    const fail = (message: string, details: readonly string[] = []): number => {
        env.err(paint('redBright', message));
        for (const line of details) env.err(`  ${line}`);
        return 1;
    };

    let args: ReturnType<typeof parseArgs>;
    try {
        args = parseArgs(argv);
    } catch (error) {
        return fail(describe(error), ['Run with --help for usage.']);
    }

    if (args.help) {
        env.out(usage());
        return 0;
    }
    if (args.version) {
        env.out(appInfo.version);
        return 0;
    }
    if (args.list) {
        env.out(listing());
        return 0;
    }

    const log = (line: string) => {
        if (!args.quiet) env.out(line);
    };

    for (const option of args.unknown) env.err(paint('yellow', `Ignoring unknown option ${option}`));
    log(paint('yellowBright', `Free texture packer CLI v${appInfo.version}`));

    try {
        if (!args.project && args.inputs.length === 0) {
            throw new CliError('Choose a project with --project, or name images or folders', [
                'Run with --help for usage.',
            ]);
        }

        const projectFile = args.project ? path.resolve(env.cwd, args.project) : undefined;
        const project = projectFile ? await readProject(projectFile) : undefined;
        const projectDir = projectFile ? path.dirname(projectFile) : env.cwd;

        const custom = {
            ...(args.customTemplate !== undefined ? { template: args.customTemplate } : {}),
            ...(args.customExt !== undefined ? { ext: args.customExt } : {}),
        };
        const overrides =
            args.customTemplate !== undefined && args.overrides.exporter === undefined
                ? { ...args.overrides, exporter: 'custom' }
                : args.overrides;
        const packOptions = applyOverrides(project?.packOptions ?? applyPackOptionsDefaults({}), overrides);
        const exporter = await exporterTemplate(packOptions, custom, env.cwd);
        if (packOptions.textureFormat === 'ktx2' && getExporterByType(packOptions.exporter)?.ktx2 === 'no') {
            env.err(
                paint('yellow', `${packOptions.exporter} can't load KTX2; use another --texture-format, such as png`),
            );
        }

        // Relative paths in a project are relative to the project file, on the command line to the current folder.
        const savePath = project?.savePath || packOptions.savePath;
        const output = args.output
            ? path.resolve(env.cwd, args.output)
            : savePath
              ? path.resolve(projectDir, savePath)
              : projectDir;

        const lists: InputList[] = [];
        if (project) lists.push({ images: project.images, folders: project.folders, baseDir: projectDir });
        if (args.inputs.length) lists.push({ images: args.inputs, folders: [], baseDir: env.cwd });

        const { images: sources, problems } = await collectImages(lists);
        if (problems.length) throw new CliError(problemsTitle(problems.length), problems);
        if (sources.length === 0) {
            throw new CliError(projectFile ? `No images found in the project ${projectFile}` : 'No images found');
        }

        const codecs = env.codecs ?? createCodecs({ wasm: nodeWasmProvider });
        const images = await decodeAll(sources, codecs);

        log(
            `Packing ${sources.length} ${sources.length === 1 ? 'image' : 'images'}${projectFile ? ` of ${projectFile}` : ''}`,
        );
        const format = getTextureFormat(packOptions.textureFormat).label;
        let files: OutputFile[];
        try {
            files = await packToFiles({
                images,
                packOptions,
                ...exporter,
                appInfo,
                codecs,
                onSheet: (index, count) => log(`Encoding sheet ${index + 1} of ${count} as ${format}`),
            });
        } catch (error) {
            if (error instanceof PackError) {
                throw new CliError(
                    `Packing failed: a sprite does not fit; the sheet size must be at least ${error.minWidth}x${error.minHeight}`,
                );
            }
            throw new CliError(`Packing failed: ${describe(error)}`);
        }

        try {
            await mkdir(output, { recursive: true });
            for (const file of files) {
                const target = path.join(output, file.name);
                log(`Writing ${paint('greenBright', target)}`);
                await writeFile(target, file.content);
            }
        } catch (error) {
            throw new CliError(`Cannot write the result: ${describe(error)}`);
        }

        log(paint('yellowBright', 'Done'));
        return 0;
    } catch (error) {
        if (error instanceof CliError) return fail(error.message, error.details);
        if (error instanceof UsageError) return fail(error.message, ['Run with --help for usage.']);
        return fail(`Unexpected error: ${describe(error)}`);
    }
}
