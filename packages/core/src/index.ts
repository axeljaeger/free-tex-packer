/**
 * @free-tex-packer/core: the platform-neutral part of Free texture packer.
 *
 * Nothing in here touches the DOM, `window` or app state. Images come in as
 * opaque values with a size; pixel access and drawing go through small hooks
 * (`readPixels`, a 2D context), so the same code can run in the page, in a
 * worker with OffscreenCanvas, or in Node.
 */

export * from './exporters';
export { default as exporters } from './exporters';
export * from './filters';
export { default as filters } from './filters';
export { default as Rect, type RectLike } from './math/Rect';
export * from './packers';
export { default as packers } from './packers';
export * from './packOptions';
export * from './packProcessor';
export * from './pipeline';
export * from './project';
export * from './raster';
export * from './sheet';
export * from './splitters';
export { default as splitters } from './splitters';
export * from './textures';
export * from './trim';
export type * from './types';
export { smartSortImages } from './utils/smartSort';
