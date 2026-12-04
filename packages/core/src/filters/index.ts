import { type Filter, NoFilter } from './Filter';
import Grayscale from './Grayscale';
import Mask from './Mask';

const filters: readonly Filter[] = [NoFilter, Mask, Grayscale];

export function getFilterByType(type: string | undefined): Filter | null {
    return filters.find((item) => item.type === type) ?? null;
}

export type { Filter } from './Filter';
export { Grayscale, Mask, NoFilter };
export default filters;
