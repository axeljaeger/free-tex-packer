import { type RefObject, useEffect, useRef } from 'react';

import I18 from '../utils/I18';

/** CSS classes of the backgrounds a sheet can be shown on. */
export const TEXTURE_BACKS = ['grid-back', 'white-back', 'pink-back', 'black-back'] as const;
export type TextureBack = (typeof TEXTURE_BACKS)[number];

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 2;
export const SCALE_STEP = 0.1;

/** The next zoom level for one Ctrl+wheel step. */
export function zoomStep(scale: number, zoomIn: boolean): number {
    const value = Number((scale + (zoomIn ? SCALE_STEP : -SCALE_STEP)).toPrecision(2));
    return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

/**
 * Zooms with Ctrl+wheel over `ref`. The listener is not passive, so it can
 * stop the browser from zooming the page instead.
 */
export function useCtrlWheelZoom(ref: RefObject<HTMLElement | null>, onZoom: (zoomIn: boolean) => void): void {
    const onZoomRef = useRef(onZoom);
    onZoomRef.current = onZoom;

    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        const handleWheel = (event: WheelEvent) => {
            if (!event.ctrlKey) return;
            event.preventDefault();
            event.stopPropagation();
            onZoomRef.current(event.deltaY < 0);
        };
        element.addEventListener('wheel', handleWheel, { passive: false });
        return () => element.removeEventListener('wheel', handleWheel);
    }, [ref]);
}

export function BackgroundPicker({ value, onChange }: { value: TextureBack; onChange: (back: TextureBack) => void }) {
    return TEXTURE_BACKS.map((name) => (
        <td key={`back-color-btn-${name}`}>
            <button
                type="button"
                className={`btn-back-color ${name}${value === name ? ' selected' : ''}`}
                aria-label={`${I18.f('BACKGROUND')}: ${name.replace('-back', '')}`}
                aria-pressed={value === name}
                onClick={() => onChange(name)}
            >
                &nbsp;
            </button>
        </td>
    ));
}

export function ScaleSlider({ value, onChange }: { value: number; onChange: (scale: number) => void }) {
    return (
        <input
            type="range"
            aria-label={I18.f('SCALE')}
            min={MIN_SCALE}
            max={MAX_SCALE}
            step={SCALE_STEP}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
        />
    );
}
