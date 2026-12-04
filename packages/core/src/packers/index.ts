import MaxRectsBin from './MaxRectsBin';
import MaxRectsPacker from './MaxRectsPacker';
import OptimalPacker from './OptimalPacker';
import type { PackerClass } from './Packer';

const packers: readonly PackerClass[] = [MaxRectsBin, MaxRectsPacker, OptimalPacker];

export function getPackerByType(type: string | undefined): PackerClass | null {
    return packers.find((item) => item.type === type) ?? null;
}

export { MaxRectsBin, MaxRectsPacker, OptimalPacker };
export type { MethodProps, PackerClass } from './Packer';
export { Packer } from './Packer';
export default packers;
