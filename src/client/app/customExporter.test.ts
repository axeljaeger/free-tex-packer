import { type ExporterDefinition, getExporterByType } from '@free-tex-packer/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryStorage } from '../test-support/memoryStorage';
import { loadCustomExporter, saveCustomExporter } from './customExporter';

function customExporter(): ExporterDefinition {
    const exporter = getExporterByType('custom');
    if (!exporter) throw new Error('the custom exporter is missing');
    return exporter;
}

const custom = customExporter();
const original = { ...custom };

beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
});

function restore(): void {
    for (const key of Object.keys(custom)) {
        if (!(key in original)) delete (custom as unknown as Record<string, unknown>)[key];
    }
    Object.assign(custom, original);
}

afterEach(() => {
    restore();
    vi.unstubAllGlobals();
});

describe('custom exporter', () => {
    it('keeps a saved template for the next visit', () => {
        saveCustomExporter({
            content: '{{#rects}}{{name}}{{/rects}}',
            allowTrim: false,
            allowRotation: false,
            fileExt: 'txt',
        });
        restore();

        loadCustomExporter();
        expect(custom).toMatchObject({
            content: '{{#rects}}{{name}}{{/rects}}',
            allowTrim: false,
            allowRotation: false,
            fileExt: 'txt',
        });
    });

    it('ignores stored values of the wrong type', () => {
        localStorage.setItem(
            't-packer-custom-exporter',
            JSON.stringify({ content: 42, allowTrim: 'no', fileExt: 'csv' }),
        );
        loadCustomExporter();
        expect(custom.content).toBe(original.content);
        expect(custom).toMatchObject({ allowTrim: original.allowTrim, fileExt: 'csv' });
    });

    it('keeps the defaults without a stored template', () => {
        loadCustomExporter();
        expect(custom).toEqual(original);
    });
});
