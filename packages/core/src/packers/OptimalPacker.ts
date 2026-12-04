import { type MethodProps, Packer } from './Packer';

const METHOD = {
    Automatic: 'Automatic',
} as const;

/**
 * A marker, not a real packer: `PackProcessor` tries every other packer and
 * method when this one is selected and keeps the best result.
 */
class OptimalPacker extends Packer {
    override pack<T>(_data: T[], _method: string): T[] {
        throw new Error('OptimalPacker is a dummy and cannot be used directly');
    }

    static get type(): string {
        return 'OptimalPacker';
    }

    static get methods(): typeof METHOD {
        return METHOD;
    }

    static getMethodProps(id = ''): MethodProps {
        switch (id) {
            case METHOD.Automatic:
                return { name: 'Automatic', description: '' };
            default:
                throw Error(`Unknown method ${id}`);
        }
    }
}

export default OptimalPacker;
