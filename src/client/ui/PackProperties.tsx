import {
    exporters,
    FALLBACK_FORMATS,
    filters,
    getExporterByType,
    getPackerByType,
    getTextureFormat,
    type Ktx2Mode,
    MAX_PNG_OPTIMIZE_LEVEL,
    type PackOptions,
    packers,
    textureFormats,
} from '@free-tex-packer/core';
import FileSystem from 'platform/FileSystem';

import { startExport } from '../app/controller';
import { openDialog, setPackOptions, showMessage, useAppStore } from '../store/appStore';
import I18 from '../utils/I18';
import { DraftInput, PropertyRow } from './fields';
import { OptionCheckbox, OptionNumber, OptionSelect, OptionText } from './optionFields';

const pngOptimizeLevels = Array.from({ length: MAX_PNG_OPTIMIZE_LEVEL + 1 }, (_, level) => level);

const KTX2_MODES: readonly (readonly [Ktx2Mode, string])[] = [
    ['etc1s', 'ETC1S'],
    ['uastc', 'UASTC'],
];

const TRIM_MODES: readonly (readonly [PackOptions['trimMode'], string])[] = [
    ['trim', 'trim'],
    ['crop', 'crop'],
];

function byType(list: readonly { type: string }[]): (readonly [string, string])[] {
    return list.map((item) => [item.type, item.type] as const);
}

/** Changing the format also sets trim and rotation to what the format supports. */
function changeExporter(type: string): void {
    const exporter = getExporterByType(type);
    if (!exporter) return;
    setPackOptions({ exporter: type, allowTrim: exporter.allowTrim, allowRotation: exporter.allowRotation });
}

export default function PackProperties() {
    const options = useAppStore((state) => state.packOptions);
    const set = setPackOptions;

    const exporter = getExporterByType(options.exporter);
    const exporterAllowsRotation = exporter?.allowRotation ?? true;
    const exporterAllowsTrim = exporter?.allowTrim ?? true;
    const format = getTextureFormat(options.textureFormat);
    const isKtx2 = format.format === 'ktx2';
    const packer = getPackerByType(options.packer);

    const selectSavePath = async () => {
        try {
            const dir = await FileSystem.selectFolder();
            if (dir) set({ savePath: dir });
        } catch (error) {
            showMessage(I18.f('EXPORTER_ERROR', error instanceof Error ? error.message : String(error)));
        }
    };

    const clearSavePath = async () => {
        await FileSystem.clearFolder();
        set({ savePath: '' });
    };

    return (
        <div className="props-list back-white">
            <div className="pack-properties-container">
                <table>
                    <tbody>
                        <OptionText label="TEXTURE_NAME" name="textureName" />
                        <OptionSelect
                            label="TEXTURE_FORMAT"
                            name="textureFormat"
                            options={textureFormats.map((item) => [item.format, item.label] as const)}
                        />
                        <OptionNumber
                            label="TEXTURE_QUALITY"
                            name="textureQuality"
                            min={0}
                            max={100}
                            hidden={!format.hasQuality}
                        />
                        <OptionCheckbox label="TEXTURE_LOSSLESS" name="textureLossless" hidden={!format.hasLossless} />
                        <OptionSelect
                            label="PNG_OPTIMIZE"
                            name="pngOptimizeLevel"
                            options={pngOptimizeLevels.map(
                                (level) =>
                                    [level, level === 0 ? I18.f('PNG_OPTIMIZE_OFF') : `oxipng ${level}`] as const,
                            )}
                            hidden={format.format !== 'png'}
                        />
                        <OptionSelect label="KTX2_MODE" name="ktx2Mode" options={KTX2_MODES} hidden={!isKtx2} />
                        <OptionCheckbox label="KTX2_MIPMAPS" name="ktx2Mipmaps" hidden={!isKtx2} />
                        <OptionCheckbox
                            label="KTX2_ZSTD"
                            name="ktx2Zstd"
                            hidden={!isKtx2 || options.ktx2Mode !== 'uastc'}
                        />
                        <OptionCheckbox label="PREMULTIPLY_ALPHA" name="premultiplyAlpha" hidden={!isKtx2} />
                        <OptionSelect
                            label="FALLBACK_FORMAT"
                            name="fallbackFormat"
                            options={[
                                ['none', I18.f('FALLBACK_NONE')],
                                ...FALLBACK_FORMATS.filter((item) => item !== format.format).map(
                                    (item) => [item, getTextureFormat(item).label] as const,
                                ),
                            ]}
                        />
                        {isKtx2 ? (
                            <tr>
                                <td colSpan={3} className="texture-format-note">
                                    {I18.f('KTX2_NOTE')}
                                </td>
                            </tr>
                        ) : null}
                        {isKtx2 && exporter && exporter.ktx2 !== 'yes' ? (
                            <tr>
                                <td colSpan={3} className="texture-format-note">
                                    {exporter.ktx2 === 'no'
                                        ? I18.f('KTX2_UNSUPPORTED', exporter.type)
                                        : I18.f('KTX2_NEEDS_LOADER', exporter.type)}
                                </td>
                            </tr>
                        ) : null}
                        <OptionCheckbox label="REMOVE_FILE_EXT" name="removeFileExtension" />
                        <OptionCheckbox label="PREPEND_FOLDER" name="prependFolderName" />
                        <OptionCheckbox label="BASE64_EXPORT" name="base64Export" />
                        <OptionNumber label="SCALE" name="scale" min={0} />
                        <OptionSelect label="FILTER" name="filter" options={byType(filters)} />
                        <OptionSelect
                            label="FORMAT"
                            name="exporter"
                            options={byType(exporters)}
                            onChange={changeExporter}
                            extra={
                                <button
                                    type="button"
                                    className="edit-btn back-800"
                                    aria-label={I18.f('EDIT_CUSTOM_FORMAT')}
                                    title={I18.f('EDIT_CUSTOM_FORMAT')}
                                    style={{ visibility: exporter?.type === 'custom' ? 'visible' : 'hidden' }}
                                    onClick={() => openDialog('editCustomExporter')}
                                ></button>
                            }
                        />
                        {/* The name of the ZIP download; an export into a folder keeps the texture names. */}
                        <PropertyRow label="FILE_NAME" hidden={FileSystem.native || !!options.savePath}>
                            {(id) => (
                                <DraftInput id={id} value={options.fileName} onCommit={(v) => set({ fileName: v })} />
                            )}
                        </PropertyRow>
                        <PropertyRow
                            label="SAVE_PATH"
                            hidden={!FileSystem.native && !FileSystem.canSaveToFolder}
                            extra={
                                <>
                                    <button
                                        type="button"
                                        className="folder-btn back-800"
                                        aria-label={I18.f('SAVE_PATH_SELECT')}
                                        title={I18.f('SAVE_PATH_SELECT')}
                                        onClick={() => void selectSavePath()}
                                    ></button>
                                    {!FileSystem.native && options.savePath ? (
                                        <button
                                            type="button"
                                            className="clear-btn back-800 color-white"
                                            aria-label={I18.f('SAVE_PATH_CLEAR')}
                                            title={I18.f('SAVE_PATH_CLEAR')}
                                            onClick={() => void clearSavePath()}
                                        >
                                            ×
                                        </button>
                                    ) : null}
                                </>
                            }
                        >
                            {(id) =>
                                FileSystem.native ? (
                                    <DraftInput
                                        id={id}
                                        value={options.savePath}
                                        onCommit={(v) => set({ savePath: v })}
                                    />
                                ) : (
                                    // The browser only names the folder it may write to; it can't be typed in.
                                    <input
                                        id={id}
                                        type="text"
                                        readOnly
                                        className="border-color-gray"
                                        value={options.savePath}
                                        placeholder={I18.f('SAVE_PATH_ZIP')}
                                    />
                                )
                            }
                        </PropertyRow>
                        <tr>
                            <td colSpan={3} className="center-align">
                                <button
                                    type="button"
                                    className="btn back-800 border-color-gray color-white"
                                    onClick={() => void startExport()}
                                >
                                    {I18.f('EXPORT')}
                                </button>
                            </td>
                        </tr>

                        <OptionNumber label="WIDTH" name="width" min={0} />
                        <OptionNumber label="HEIGHT" name="height" min={0} />
                        <OptionCheckbox label="FIXED_SIZE" name="fixedSize" />
                        <OptionCheckbox label="POWER_OF_TWO" name="powerOfTwo" />
                        <OptionNumber label="PADDING" name="padding" min={0} live />
                        <OptionNumber label="EXTRUDE" name="extrude" min={0} live />
                        <OptionCheckbox
                            label="ALLOW_ROTATION"
                            name="allowRotation"
                            disabled={!exporterAllowsRotation}
                        />
                        <OptionCheckbox label="ALLOW_TRIM" name="allowTrim" disabled={!exporterAllowsTrim} />
                        <OptionSelect
                            label="TRIM_MODE"
                            name="trimMode"
                            options={TRIM_MODES}
                            disabled={!exporterAllowsTrim || !options.allowTrim}
                        />
                        <OptionNumber label="ALPHA_THRESHOLD" name="alphaThreshold" min={0} max={255} />
                        <OptionCheckbox label="DETECT_IDENTICAL" name="detectIdentical" />
                        <OptionSelect label="PACKER" name="packer" options={byType(packers)} />
                        <OptionSelect
                            label="PACKER_METHOD"
                            name="packerMethod"
                            options={Object.keys(packer?.methods ?? {}).map((method) => [method, method] as const)}
                        />
                    </tbody>
                </table>
            </div>
        </div>
    );
}
