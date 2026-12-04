import type { PixelBuffer } from '../types';

/** A per-pixel filter applied to the finished sheet before encoding. */
export interface Filter {
    readonly type: string;
    /** Changes `pixels` in place and returns them. */
    apply<T extends PixelBuffer>(pixels: T): T;
}

export const NoFilter: Filter = {
    type: 'none',
    apply: (pixels) => pixels,
};

export default NoFilter;
