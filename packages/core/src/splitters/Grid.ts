import { fixFileName, type SplitFrame, type Splitter } from './Splitter';

/** Cuts the texture into equal cells; the fallback when no data file matches. */
const Grid: Splitter = {
    type: 'Grid',
    inverseRotation: false,

    check: () => true,

    split(_data, options) {
        const res: SplitFrame[] = [];

        const fw = options.width + options.padding * 2;
        const fh = options.height + options.padding * 2;

        const cols = Math.floor(options.textureWidth / fw);
        const rows = Math.floor(options.textureHeight / fh);

        const digits = `${cols * rows}`.length;

        let ix = 0;
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                res.push({
                    name: fixFileName(`${ix}`.padStart(digits, '0')),
                    frame: {
                        x: x * fw + options.padding,
                        y: y * fh + options.padding,
                        w: options.width,
                        h: options.height,
                    },
                    spriteSourceSize: { x: 0, y: 0, w: options.width, h: options.height },
                    sourceSize: { w: options.width, h: options.height },
                    trimmed: false,
                    rotated: false,
                });
                ix++;
            }
        }

        return res;
    },
};

export default Grid;
