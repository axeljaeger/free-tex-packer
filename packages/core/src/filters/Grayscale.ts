import type { Filter } from './Filter';

/** Converts to luma with the Rec. 709 coefficients and keeps alpha. */
const Grayscale: Filter = {
    type: 'grayscale',
    apply(pixels) {
        const data = pixels.data;
        for (let i = 0; i < data.length; i += 4) {
            const v = 0.2126 * (data[i] ?? 0) + 0.7152 * (data[i + 1] ?? 0) + 0.0722 * (data[i + 2] ?? 0);
            data[i] = v;
            data[i + 1] = v;
            data[i + 2] = v;
        }
        return pixels;
    },
};

export default Grayscale;
