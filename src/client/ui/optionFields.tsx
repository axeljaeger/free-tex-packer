import type { PackOptions } from '@free-tex-packer/core';
import type { ReactNode } from 'react';

import { setPackOptions, useAppStore } from '../store/appStore';
import type { MessageKey } from '../utils/I18';
import { Checkbox, DraftInput, PropertyRow, Select, toNumber } from './fields';

/** The pack options whose value is a `V`. */
type OptionKey<V> = { [K in keyof PackOptions]-?: PackOptions[K] extends V ? K : never }[keyof PackOptions];

/** Reads one pack option; the field re-renders only when that option changes. */
function useOption<K extends keyof PackOptions>(name: K): PackOptions[K] {
    return useAppStore((state) => state.packOptions[name]);
}

function setOption<K extends keyof PackOptions>(name: K, value: PackOptions[K]): void {
    setPackOptions({ [name]: value } as Pick<PackOptions, K>);
}

interface RowProps {
    /** I18 key of the label; `<label>_TITLE` is the tooltip. */
    label: MessageKey;
    hidden?: boolean;
    extra?: ReactNode;
}

/** A checkbox for a boolean pack option. A disabled option shows as off: the export ignores it. */
export function OptionCheckbox({
    name,
    disabled = false,
    ...row
}: RowProps & { name: OptionKey<boolean>; disabled?: boolean }) {
    const value = useOption(name);
    return (
        <PropertyRow {...row}>
            {(id) => (
                <Checkbox
                    id={id}
                    checked={value && !disabled}
                    disabled={disabled}
                    onChange={(v) => setOption(name, v)}
                />
            )}
        </PropertyRow>
    );
}

/**
 * A number input for a numeric pack option, committed on blur or Enter (or
 * while typing with `live`). An empty or invalid entry keeps the current value.
 */
export function OptionNumber({
    name,
    min,
    max,
    live,
    ...row
}: RowProps & { name: OptionKey<number>; min?: number; max?: number; live?: boolean }) {
    const value = useOption(name);
    return (
        <PropertyRow {...row}>
            {(id) => (
                <DraftInput
                    id={id}
                    type="number"
                    min={min}
                    max={max}
                    live={live}
                    value={value}
                    onCommit={(v) => setOption(name, toNumber(v, value))}
                />
            )}
        </PropertyRow>
    );
}

/** A text input for a string pack option, committed on blur or Enter. */
export function OptionText({ name, ...row }: RowProps & { name: OptionKey<string> }) {
    const value = useOption(name);
    return (
        <PropertyRow {...row}>
            {(id) => <DraftInput id={id} value={value} onCommit={(v) => setOption(name, v)} />}
        </PropertyRow>
    );
}

/** A select for a pack option; `onChange` replaces the plain store update, for options that change others. */
export function OptionSelect<K extends OptionKey<string | number>>({
    name,
    options,
    disabled,
    onChange,
    ...row
}: RowProps & {
    name: K;
    /** Values with their labels. */
    options: readonly (readonly [PackOptions[K], string])[];
    disabled?: boolean;
    onChange?: (value: PackOptions[K]) => void;
}) {
    const value = useOption(name);
    return (
        <PropertyRow {...row}>
            {(id) => (
                <Select<PackOptions[K] & (string | number)>
                    id={id}
                    value={value as PackOptions[K] & (string | number)}
                    options={options as readonly (readonly [PackOptions[K] & (string | number), string])[]}
                    disabled={disabled}
                    onChange={onChange ?? ((v) => setOption(name, v))}
                />
            )}
        </PropertyRow>
    );
}
