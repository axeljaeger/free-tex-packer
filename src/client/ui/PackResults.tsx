import { useId, useRef, useState } from 'react';

import { setPreviewEnabled } from '../app/controller';
import { clearSelection, selectImage, useAppStore } from '../store/appStore';
import I18 from '../utils/I18';
import SpritesPlayer from './SpritesPlayer';
import TextureView from './TextureView';
import {
    BackgroundPicker,
    ScaleSlider,
    TEXTURE_BACKS,
    type TextureBack,
    useCtrlWheelZoom,
    zoomStep,
} from './viewControls';

export default function PackResults() {
    const sheets = useAppStore((state) => state.sheets);
    const selectedImages = useAppStore((state) => state.selection.selected);
    const preview = useAppStore((state) => state.preview);

    const [textureBack, setTextureBack] = useState<TextureBack>(TEXTURE_BACKS[0]);
    const [displayOutline, setDisplayOutline] = useState(false);
    const [playerVisible, setPlayerVisible] = useState(false);
    const [scale, setScale] = useState(1);
    const containerRef = useRef<HTMLDivElement>(null);
    const id = useId();

    useCtrlWheelZoom(containerRef, (zoomIn) => setScale((value) => zoomStep(value, zoomIn)));

    return (
        <div className="results-view border-color-gray">
            <div className="results-view-wrapper">
                {/* biome-ignore lint/a11y/noStaticElementInteractions: a click on the empty area clears the selection, as a convenience next to the images list. */}
                {/* biome-ignore lint/a11y/useKeyWithClickEvents: see above; the images list offers the same by keyboard. */}
                <div
                    ref={containerRef}
                    className="results-view-container back-white"
                    onClick={() => {
                        if (!playerVisible) clearSelection();
                    }}
                >
                    <div className={playerVisible ? 'block-hidden' : 'block-visible'}>
                        {sheets.map((sheet, ix) => (
                            <TextureView
                                // biome-ignore lint/suspicious/noArrayIndexKey: sheets have no identity of their own; their order is their identity.
                                key={`tex-view-${ix}`}
                                sheet={sheet}
                                preview={preview.enabled ? (preview.canvases?.[ix] ?? null) : null}
                                scale={scale}
                                textureBack={textureBack}
                                selectedImages={selectedImages}
                                displayOutline={displayOutline}
                                onSelect={selectImage}
                            />
                        ))}
                    </div>
                    <div className={playerVisible ? 'block-visible' : 'block-hidden'}>
                        <SpritesPlayer
                            sheets={sheets}
                            playing={playerVisible}
                            textureBack={textureBack}
                            selectedImages={selectedImages}
                        />
                    </div>
                </div>

                <div className="results-view-footer back-white border-color-gray">
                    <hr />

                    <table>
                        <tbody>
                            <tr>
                                <BackgroundPicker value={textureBack} onChange={setTextureBack} />
                                <td>
                                    <label htmlFor={`${id}-outline`}>{I18.f('DISPLAY_OUTLINES')}</label>
                                </td>
                                <td>
                                    <input
                                        type="checkbox"
                                        id={`${id}-outline`}
                                        checked={displayOutline}
                                        onChange={(e) => setDisplayOutline(e.target.checked)}
                                    />
                                </td>
                                <td title={I18.f('COMPRESSION_PREVIEW_TITLE')}>
                                    <label htmlFor={`${id}-preview`}>{I18.f('COMPRESSION_PREVIEW')}</label>
                                </td>
                                <td title={I18.f('COMPRESSION_PREVIEW_TITLE')}>
                                    <input
                                        type="checkbox"
                                        id={`${id}-preview`}
                                        checked={preview.enabled}
                                        onChange={(e) => setPreviewEnabled(e.target.checked)}
                                    />
                                    {preview.info ? <span className="preview-info">{preview.info}</span> : null}
                                </td>
                                <td>{I18.f('SCALE')}</td>
                                <td>
                                    <ScaleSlider value={scale} onChange={setScale} />
                                </td>
                                <td>
                                    <button
                                        type="button"
                                        className="btn back-800 border-color-gray color-white"
                                        aria-pressed={playerVisible}
                                        onClick={() => setPlayerVisible(!playerVisible)}
                                    >
                                        {I18.f('SHOW_SPRITES')}
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
