import type { Packable } from '../types';

export interface MethodProps {
    name: string;
    description: string;
}

/** Places sprites into one bin of a fixed size. */
export abstract class Packer {
    /**
     * Places as many of `data` as fit. Each placed item gets `frame.x`, `frame.y`
     * and possibly `rotated` set, and is returned; items that do not fit are left out.
     */
    abstract pack<T extends Packable>(data: T[], method: string): T[];
}

/** The static side of a packer: what the UI lists and `PackProcessor` instantiates. */
export interface PackerClass {
    readonly type: string;
    readonly methods: Readonly<Record<string, string>>;
    getMethodProps(id: string): MethodProps;
    new (width: number, height: number, allowRotate?: boolean): Packer;
}

export default Packer;
