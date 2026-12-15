/**
 * The pack options as command line flags. Every key of `packOptions` in a
 * project file is a flag in kebab case (`textureName` → `--texture-name`);
 * the camel-case key works too.
 */
import {
    applyPackOptionsDefaults,
    exporters,
    FALLBACK_FORMATS,
    filters,
    getPackerByType,
    type PackOptions,
    packers,
    textureFormats,
} from '@free-tex-packer/core';

export type OverridableKey = Exclude<keyof PackOptions, 'savePath' | 'fileName'>;

export interface PackFlag {
    key: OverridableKey;
    type: 'string' | 'number' | 'boolean';
    /** Placeholder for the value in the help. */
    arg?: string;
    description: string;
    min?: number;
    max?: number;
    /** Allowed values; `options` are the pack options so far, for values that depend on others. */
    choices?: (options: PackOptions) => readonly string[];
}

const exporterTypes = () => exporters.map((item) => item.type);
const packerMethods = (options: PackOptions) => Object.keys(getPackerByType(options.packer)?.methods ?? {});

export const PACK_FLAGS: readonly PackFlag[] = [
    { key: 'textureName', type: 'string', arg: 'name', description: 'base name of the output files (texture)' },
    {
        key: 'exporter',
        type: 'string',
        arg: 'name',
        description: 'data file format (JSON (hash))',
        choices: exporterTypes,
    },
    {
        key: 'textureFormat',
        type: 'string',
        arg: 'format',
        description: 'image format: png, jpg, webp, avif or ktx2 (png)',
        choices: () => textureFormats.map((item) => item.format),
    },
    {
        key: 'textureQuality',
        type: 'number',
        arg: '0-100',
        description: 'quality of jpg, webp, avif and ktx2 (80)',
        min: 0,
        max: 100,
    },
    { key: 'textureLossless', type: 'boolean', description: 'lossless webp or avif' },
    {
        key: 'pngOptimizeLevel',
        type: 'number',
        arg: '0-6',
        description: 'oxipng level for png, 0 is off (0)',
        min: 0,
        max: 6,
    },
    {
        key: 'ktx2Mode',
        type: 'string',
        arg: 'mode',
        description: 'ktx2 compression: uastc or etc1s (uastc)',
        choices: () => ['uastc', 'etc1s'],
    },
    { key: 'ktx2Mipmaps', type: 'boolean', description: 'ktx2 with mipmaps (power-of-two sheets)' },
    { key: 'ktx2Zstd', type: 'boolean', description: 'Zstandard supercompression for uastc (on)' },
    { key: 'premultiplyAlpha', type: 'boolean', description: 'premultiply alpha before ktx2 compression' },
    {
        key: 'fallbackFormat',
        type: 'string',
        arg: 'format',
        description: 'second image of each sheet: none, png, jpg, webp or avif (none)',
        choices: () => ['none', ...FALLBACK_FORMATS],
    },
    { key: 'width', type: 'number', arg: 'px', description: 'maximum sheet width, 0 for no limit (2048)', min: 0 },
    { key: 'height', type: 'number', arg: 'px', description: 'maximum sheet height, 0 for no limit (2048)', min: 0 },
    { key: 'fixedSize', type: 'boolean', description: 'sheets always have width x height' },
    { key: 'powerOfTwo', type: 'boolean', description: 'power-of-two sheet sizes' },
    { key: 'padding', type: 'number', arg: 'px', description: 'space around each sprite (0)', min: 0 },
    { key: 'extrude', type: 'number', arg: 'px', description: 'repeat the edge pixels of each sprite (0)', min: 0 },
    { key: 'allowRotation', type: 'boolean', description: 'rotate sprites to save space (on)' },
    { key: 'allowTrim', type: 'boolean', description: 'trim transparent borders (on)' },
    {
        key: 'trimMode',
        type: 'string',
        arg: 'mode',
        description: 'trim keeps the original size in the data, crop does not (trim)',
        choices: () => ['trim', 'crop'],
    },
    {
        key: 'alphaThreshold',
        type: 'number',
        arg: '0-255',
        description: 'alpha up to this counts as transparent when trimming (0)',
        min: 0,
        max: 255,
    },
    { key: 'detectIdentical', type: 'boolean', description: 'store identical sprites once (on)' },
    {
        key: 'packer',
        type: 'string',
        arg: 'name',
        description: 'MaxRectsBin, MaxRectsPacker or OptimalPacker (MaxRectsBin)',
        choices: () => packers.map((item) => item.type),
    },
    {
        key: 'packerMethod',
        type: 'string',
        arg: 'name',
        description: 'method of the packer, see --list',
        choices: packerMethods,
    },
    { key: 'scale', type: 'number', arg: 'factor', description: 'scale the sheets on export (1)', min: 0.01 },
    {
        key: 'filter',
        type: 'string',
        arg: 'name',
        description: 'none, mask or grayscale (none)',
        choices: () => filters.map((item) => item.type),
    },
    { key: 'removeFileExtension', type: 'boolean', description: 'sprite names without file extension' },
    { key: 'prependFolderName', type: 'boolean', description: 'sprite names with their folder (on)' },
    { key: 'base64Export', type: 'boolean', description: 'embed the image in the data file as base64' },
];

export function kebabCase(key: string): string {
    return key.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`);
}

const flagsByName = new Map<string, PackFlag>();
for (const flag of PACK_FLAGS) {
    flagsByName.set(kebabCase(flag.key), flag);
    flagsByName.set(flag.key, flag);
}

/** The pack option behind `--name`, if any. */
export function findPackFlag(name: string): PackFlag | undefined {
    return flagsByName.get(name);
}

/** Names that the original free-tex-packer-core used for some exporters. */
const EXPORTER_ALIASES: Readonly<Record<string, string>> = {
    css: 'css (modern)',
    oldcss: 'css (old)',
    pixi: 'pixi.js',
    unreal: 'UnrealEngine',
};

function normalize(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Matches a value against the choices, ignoring case, spaces and punctuation: `jsonhash` is `JSON (hash)`. */
export function matchChoice(value: string, choices: readonly string[], key?: OverridableKey): string | undefined {
    const exact = choices.find((choice) => choice === value);
    if (exact !== undefined) return exact;
    const wanted = normalize(value);
    const loose = choices.find((choice) => normalize(choice) === wanted);
    if (loose !== undefined) return loose;
    if (key === 'exporter') {
        const alias = EXPORTER_ALIASES[wanted];
        if (alias !== undefined && choices.includes(alias)) return alias;
    }
    return undefined;
}

export class UsageError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'UsageError';
    }
}

/** Overrides as given on the command line, before checking them against each other. */
export type RawOverrides = Partial<Record<OverridableKey, string | boolean>>;

function flagName(flag: PackFlag): string {
    return `--${kebabCase(flag.key)}`;
}

const TRUE_WORDS = ['true', 'yes', 'on', '1'];
const FALSE_WORDS = ['false', 'no', 'off', '0'];

/**
 * The pack options with the command line overrides applied. Checks every
 * override and throws a `UsageError` that names the allowed values.
 */
export function applyOverrides(base: PackOptions, overrides: RawOverrides): PackOptions {
    const merged: Record<string, unknown> = { ...base };

    for (const flag of PACK_FLAGS) {
        const raw = overrides[flag.key];
        if (raw === undefined) continue;

        if (flag.type === 'boolean') {
            if (typeof raw === 'boolean') {
                merged[flag.key] = raw;
            } else if (TRUE_WORDS.includes(raw.toLowerCase())) {
                merged[flag.key] = true;
            } else if (FALSE_WORDS.includes(raw.toLowerCase())) {
                merged[flag.key] = false;
            } else {
                throw new UsageError(`${flagName(flag)} is on or off, not "${raw}"`);
            }
        } else if (flag.type === 'number') {
            const value = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : Number.NaN;
            if (!Number.isFinite(value)) throw new UsageError(`${flagName(flag)} needs a number, not "${String(raw)}"`);
            if ((flag.min !== undefined && value < flag.min) || (flag.max !== undefined && value > flag.max)) {
                const range =
                    flag.max === undefined ? `at least ${flag.min}` : `between ${flag.min ?? 0} and ${flag.max}`;
                throw new UsageError(`${flagName(flag)} must be ${range}, not ${value}`);
            }
            merged[flag.key] = value;
        } else {
            if (typeof raw !== 'string') throw new UsageError(`${flagName(flag)} needs a value`);
            merged[flag.key] = raw;
        }
    }

    // Choices can depend on other options (the methods on the packer), so match them in list order.
    for (const flag of PACK_FLAGS) {
        const raw = overrides[flag.key];
        if (raw === undefined || !flag.choices) continue;
        const choices = flag.choices(applyPackOptionsDefaults(merged));
        const value = matchChoice(String(raw), choices, flag.key);
        if (value === undefined) {
            throw new UsageError(`Unknown ${flagName(flag)} "${String(raw)}". Choose one of: ${choices.join(', ')}`);
        }
        merged[flag.key] = value;
    }

    // A new packer makes the project's method meaningless unless it has one of the same name.
    if (overrides.packer !== undefined && overrides.packerMethod === undefined) {
        const methods = packerMethods(applyPackOptionsDefaults(merged));
        if (!methods.includes(String(merged['packerMethod']))) delete merged['packerMethod'];
    }

    return applyPackOptionsDefaults(merged);
}
