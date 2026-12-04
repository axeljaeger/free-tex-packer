import { type ReactNode, useId, useLayoutEffect, useState } from 'react';

import I18, { type MessageKey } from '../utils/I18';

/** A row of the properties table: label, control and an optional button. Hidden rows stay out of the layout. */
export function PropertyRow({
    label,
    title,
    hidden = false,
    extra,
    children,
}: {
    label: MessageKey;
    /** The tooltip; by default the text of `<label>_TITLE`, if there is one. */
    title?: string;
    hidden?: boolean;
    extra?: ReactNode;
    children: (id: string) => ReactNode;
}) {
    const id = useId();
    if (hidden) return null;
    const titleKey = `${label}_TITLE`;
    const tooltip = title ?? (I18.has(titleKey) ? I18.f(titleKey) : undefined);
    return (
        <tr title={tooltip}>
            <td>
                <label htmlFor={id}>{I18.f(label)}</label>
            </td>
            <td>{children(id)}</td>
            <td>{extra}</td>
        </tr>
    );
}

/**
 * A text or number input that keeps what the user types and commits it on
 * blur or Enter, or on every change with `live`.
 */
export function DraftInput({
    id,
    type = 'text',
    value,
    onCommit,
    live = false,
    min,
    max,
    disabled,
}: {
    id: string;
    type?: 'text' | 'number';
    value: string | number;
    onCommit: (value: string) => void;
    live?: boolean | undefined;
    min?: number | undefined;
    max?: number | undefined;
    disabled?: boolean | undefined;
}) {
    const [draft, setDraft] = useState(String(value));

    // A new value from outside (validation, a loaded project) replaces the draft.
    useLayoutEffect(() => setDraft(String(value)), [value]);

    const commit = (next: string) => {
        if (next !== String(value)) onCommit(next);
    };

    return (
        <input
            id={id}
            type={type}
            className="border-color-gray"
            value={draft}
            min={min}
            max={max}
            disabled={disabled}
            onChange={(e) => {
                setDraft(e.target.value);
                // An empty field is a number being retyped; it is committed on blur.
                if (live && e.target.value.trim() !== '') commit(e.target.value);
            }}
            onBlur={() => {
                commit(draft);
                // Show the stored value again, also when the entry was invalid and changed nothing.
                setDraft(String(value));
            }}
            onKeyDown={(e) => {
                if (e.key === 'Enter') commit(draft);
            }}
        />
    );
}

export function Checkbox({
    id,
    checked,
    onChange,
    disabled,
}: {
    id: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean | undefined;
}) {
    return (
        <input
            id={id}
            type="checkbox"
            className="border-color-gray"
            checked={checked}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked)}
        />
    );
}

export function Select<T extends string | number>({
    id,
    value,
    options,
    onChange,
    disabled,
}: {
    id: string;
    value: T;
    /** Values with their labels. */
    options: readonly (readonly [T, string])[];
    onChange: (value: T) => void;
    disabled?: boolean | undefined;
}) {
    return (
        <select
            id={id}
            className="border-color-gray"
            value={String(value)}
            disabled={disabled}
            onChange={(e) => {
                const option = options.find(([item]) => String(item) === e.target.value);
                if (option) onChange(option[0]);
            }}
        >
            {options.map(([item, label]) => (
                <option key={String(item)} value={String(item)}>
                    {label}
                </option>
            ))}
        </select>
    );
}

/** A number from an input, or `fallback` for an empty or invalid entry. */
export function toNumber(value: string, fallback = 0): number {
    const number = Number(value);
    return value.trim() !== '' && Number.isFinite(number) ? number : fallback;
}
