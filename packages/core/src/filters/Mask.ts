import type { Filter } from './Filter';

/** Paints every pixel with any alpha white and every fully transparent one black; keeps alpha. */
const Mask: Filter = {
    type: 'mask',
    apply(pixels) {
        const data = pixels.data;
        for (let i = 0; i < data.length; i += 4) {
            const value = data[i + 3] === 0 ? 0 : 255;
            data[i] = value;
            data[i + 1] = value;
            data[i + 2] = value;
        }
        return pixels;
    },
};

export default Mask;
