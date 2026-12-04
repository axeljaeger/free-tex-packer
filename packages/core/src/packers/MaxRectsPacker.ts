import { MaxRectsPacker as MaxRectsPackerEngine, PACKING_LOGIC } from 'maxrects-packer';

import type { Packable } from '../types';
import { type MethodProps, Packer } from './Packer';

const METHOD = {
    Smart: 'Smart',
    SmartArea: 'SmartArea',
    Square: 'Square',
    SquareArea: 'SquareArea',
} as const;

interface EngineRect<T> {
    width: number;
    height: number;
    x: number;
    y: number;
    rot?: boolean;
    data: T;
}

/** Adapter for the `maxrects-packer` library. */
class MaxRectsPacker extends Packer {
    constructor(
        private readonly binWidth: number,
        private readonly binHeight: number,
        private readonly allowRotate = false,
    ) {
        super();
    }

    override pack<T extends Packable>(data: T[], method: string): T[] {
        const packer = new MaxRectsPackerEngine<EngineRect<T>>(this.binWidth, this.binHeight, 0, {
            smart: method === METHOD.Smart || method === METHOD.SmartArea,
            pot: false,
            square: method === METHOD.Square || method === METHOD.SquareArea,
            allowRotation: this.allowRotate,
            logic:
                method === METHOD.Smart || method === METHOD.Square ? PACKING_LOGIC.MAX_EDGE : PACKING_LOGIC.MAX_AREA,
        });

        packer.addArray(data.map((item) => ({ width: item.frame.w, height: item.frame.h, x: 0, y: 0, data: item })));

        const bin = packer.bins[0];
        if (!bin) return [];

        const result: T[] = [];
        for (const rect of bin.rects) {
            rect.data.frame.x = rect.x;
            rect.data.frame.y = rect.y;
            if (rect.rot) {
                rect.data.rotated = true;
            }
            result.push(rect.data);
        }
        return result;
    }

    static get type(): string {
        return 'MaxRectsPacker';
    }

    static get methods(): typeof METHOD {
        return METHOD;
    }

    static getMethodProps(id = ''): MethodProps {
        switch (id) {
            case METHOD.Smart:
                return { name: 'Smart edge logic', description: '' };
            case METHOD.SmartArea:
                return { name: 'Smart area logic', description: '' };
            case METHOD.Square:
                return { name: 'Square edge logic', description: '' };
            case METHOD.SquareArea:
                return { name: 'Square area logic', description: '' };
            default:
                throw Error(`Unknown method ${id}`);
        }
    }
}

export default MaxRectsPacker;
