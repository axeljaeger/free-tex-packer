import { describe, expect, it } from 'vitest';

import { applyPackOptionsDefaults } from './packOptions';
import { createProject, PROJECT_FORMAT_VERSION, ProjectFormatError, parseProject, serializeProject } from './project';

/** A project as Free texture packer 0.6 (Electron) saved it. */
const legacyProject = {
    meta: { version: '0.6.7' },
    savePath: '/home/me/game/assets',
    images: ['/home/me/art/logo.png'],
    folders: ['/home/me/art/hero'],
    packOptions: { textureName: 'hero', exporter: 'Phaser 3', packer: 'MaxRectsBin', tinify: true, tinifyKey: 'k' },
};

describe('parseProject', () => {
    it('migrates an unversioned project to the current format', () => {
        const project = parseProject(JSON.stringify(legacyProject));

        expect(project.formatVersion).toBe(PROJECT_FORMAT_VERSION);
        expect(project.meta.version).toBe('0.6.7');
        expect(project.images).toEqual(['/home/me/art/logo.png']);
        expect(project.folders).toEqual(['/home/me/art/hero']);
        expect(project.savePath).toBe('/home/me/game/assets');
        expect(project.packOptions).toEqual(
            applyPackOptionsDefaults({ textureName: 'hero', exporter: 'Phaser 3', packer: 'MaxRectsBin' }),
        );
        expect(project.packOptions).not.toHaveProperty('tinify');
    });

    it('reads the image objects the Electron app wrote', () => {
        const project = parseProject({
            images: [{ name: 'logo.png', path: '/home/me/art/logo.png', folder: '' }, 'b.png', { name: 'x' }],
        });
        expect(project.images).toEqual(['/home/me/art/logo.png', 'b.png']);
    });

    it('round-trips a current project', () => {
        const project = createProject({
            appVersion: '1.0.0',
            savePath: '',
            images: ['a.png'],
            folders: [],
            packOptions: applyPackOptionsDefaults({}),
        });
        expect(parseProject(serializeProject(project))).toEqual(project);
    });

    it('tolerates missing or broken fields', () => {
        expect(parseProject({ images: 'x', folders: [1, 'f'], meta: null })).toMatchObject({
            images: [],
            folders: ['f'],
            meta: { version: '' },
            savePath: '',
        });
    });

    it('rejects things that are not projects', () => {
        expect(() => parseProject('{oops')).toThrow(ProjectFormatError);
        expect(() => parseProject('[]')).toThrow(ProjectFormatError);
        expect(() => parseProject({ formatVersion: 'one' })).toThrow(ProjectFormatError);
    });

    it('rejects projects from a newer version', () => {
        expect(() => parseProject({ formatVersion: PROJECT_FORMAT_VERSION + 1 })).toThrow(/newer version/);
    });
});
