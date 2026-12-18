import { findPackFlag, kebabCase, PACK_FLAGS, type RawOverrides, UsageError } from './options';

export interface CliArgs {
    project?: string;
    output?: string;
    /** Images and folders named on the command line. */
    inputs: string[];
    overrides: RawOverrides;
    customTemplate?: string;
    customExt?: string;
    help: boolean;
    version: boolean;
    list: boolean;
    quiet: boolean;
    /** Options nobody knows; they are ignored with a warning, as the original CLI ignored them. */
    unknown: string[];
}

/** The CLI's own options that take a value. */
const VALUE_OPTIONS = {
    project: 'project',
    output: 'output',
    'custom-template': 'customTemplate',
    'custom-ext': 'customExt',
} as const satisfies Record<string, keyof CliArgs>;

const SWITCHES = {
    help: 'help',
    version: 'version',
    list: 'list',
    quiet: 'quiet',
} as const satisfies Record<string, keyof CliArgs>;

const SHORT: Readonly<Record<string, keyof typeof SWITCHES>> = { h: 'help', v: 'version', q: 'quiet' };

function isKey<T extends object>(map: T, key: string): key is Extract<keyof T, string> {
    return Object.hasOwn(map, key);
}

/**
 * Parses the command line: `--name value`, `--name=value`, `--no-<switch>` for
 * the on/off pack options, `-h`, `-v`, `-q`, and everything else as images or
 * folders. `--` ends the options.
 */
export function parseArgs(argv: readonly string[]): CliArgs {
    const args: CliArgs = {
        inputs: [],
        overrides: {},
        help: false,
        version: false,
        list: false,
        quiet: false,
        unknown: [],
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i] ?? '';

        if (arg === '--') {
            args.inputs.push(...argv.slice(i + 1));
            break;
        }

        if (!arg.startsWith('-') || arg === '-') {
            args.inputs.push(arg);
            continue;
        }

        if (!arg.startsWith('--')) {
            for (const letter of arg.slice(1)) {
                const name = SHORT[letter];
                if (name) args[SWITCHES[name]] = true;
                else args.unknown.push(`-${letter}`);
            }
            continue;
        }

        const eq = arg.indexOf('=');
        const name = eq < 0 ? arg.slice(2) : arg.slice(2, eq);
        const inline = eq < 0 ? undefined : arg.slice(eq + 1);

        /** The value: after `=`, or the next argument unless that is another option. */
        const value = (): string => {
            if (inline !== undefined) return inline;
            const next = argv[i + 1];
            if (next === undefined || next.startsWith('--')) throw new UsageError(`--${name} needs a value`);
            i++;
            return next;
        };

        if (isKey(SWITCHES, name)) {
            args[SWITCHES[name]] = true;
            continue;
        }

        if (isKey(VALUE_OPTIONS, name)) {
            const text = value();
            if (!text) throw new UsageError(`--${name} needs a value`);
            args[VALUE_OPTIONS[name]] = text;
            continue;
        }

        const flag = findPackFlag(name);
        if (flag) {
            if (flag.type === 'boolean') {
                args.overrides[flag.key] = inline ?? true;
            } else {
                args.overrides[flag.key] = value();
            }
            continue;
        }

        const negated = name.startsWith('no-') ? findPackFlag(name.slice(3)) : undefined;
        if (negated?.type === 'boolean' && inline === undefined) {
            args.overrides[negated.key] = false;
            continue;
        }

        args.unknown.push(`--${name}`);
    }

    return args;
}

function pad(text: string, width: number): string {
    return text.length >= width ? `${text}  ` : text.padEnd(width);
}

/** The text of `--help`. */
export function usage(): string {
    const column = 30;
    const packLines = PACK_FLAGS.map((flag) => {
        const name = `--${kebabCase(flag.key)}`;
        const left =
            flag.type === 'boolean' ? `${name}, --no-${kebabCase(flag.key)}` : `${name} <${flag.arg ?? 'value'}>`;
        return `  ${pad(left, column)}${flag.description}`;
    });

    return [
        'Usage: free-tex-packer-cli [--project <file.ftpp>] [options] [images or folders...]',
        '',
        'Packs images into sprite sheets and writes each sheet as an image and a data file.',
        '',
        'Input:',
        `  ${pad('--project <file>', column)}Free texture packer project (.ftpp): images, folders and pack options`,
        `  ${pad('images or folders', column)}more images (PNG, JPEG, WebP, AVIF); folders are searched recursively`,
        '',
        'Output:',
        `  ${pad('--output <folder>', column)}where to write; by default the savePath of the project, else the`,
        `  ${pad('', column)}folder of the project file, else the current folder`,
        '',
        'Pack options (override the project; defaults in parentheses):',
        ...packLines,
        `  ${pad('--custom-template <file>', column)}Mustache template for the data file (sets --exporter custom)`,
        `  ${pad('--custom-ext <ext>', column)}file extension of the custom data file (txt)`,
        '',
        'Other:',
        `  ${pad('--list', column)}list exporters, packers and methods, formats and filters`,
        `  ${pad('-q, --quiet', column)}print errors only`,
        `  ${pad('-h, --help', column)}show this help`,
        `  ${pad('-v, --version', column)}show the version`,
        '',
        'Exit code: 0 on success, 1 if anything went wrong; nothing is written then.',
    ].join('\n');
}
