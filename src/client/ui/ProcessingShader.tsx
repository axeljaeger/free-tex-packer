import { useEffect, useState } from 'react';

import I18 from '../utils/I18';

/** Shown after this delay only, so quick work does not flash the overlay. */
const SHOW_DELAY_MS = 100;

export default function ProcessingShader({ text }: { text: string | null }) {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setVisible(true), SHOW_DELAY_MS);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div
            className="processing-shader color-white"
            style={{ visibility: visible ? 'visible' : 'hidden' }}
            role="status"
            aria-live="polite"
        >
            <div className="processing-content">{text || I18.f('PLEASE_WAIT')}</div>
        </div>
    );
}
