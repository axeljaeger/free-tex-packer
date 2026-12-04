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
    type TextureFormat,
    textureFormats,
} from '@free-tex-packer/core';
import FileSystem from 'platform/FileSystem';

import { startExport } from '../app/controller';
import { openDialog, setPackOptions, showMessage, useAppStore } from '../store/appStore';
import I18 from '../utils/I18';
import { Checkbox, DraftInput, PropertyRow, Select, toNumber } from './fields';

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
            <div className="pack-properties-containter">
                <table>
                    <tbody>
                        <PropertyRow label="TEXTURE_NAME">
                            {(id) => (
                                <DraftInput
                                    id={id}
                                    value={options.textureName}
                                    onCommit={(v) => set({ textureName: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="TEXTURE_FORMAT">
                            {(id) => (
                                <Select<TextureFormat>
                                    id={id}
                                    value={options.textureFormat}
                                    options={textureFormats.map((item) => [item.format, item.label] as const)}
                                    onChange={(v) => set({ textureFormat: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="TEXTURE_QUALITY" hidden={!format.hasQuality}>
                            {(id) => (
                                <DraftInput
                                    id={id}
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={options.textureQuality}
                                    onCommit={(v) => set({ textureQuality: toNumber(v, options.textureQuality) })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="TEXTURE_LOSSLESS" hidden={!format.hasLossless}>
                            {(id) => (
                                <Checkbox
                                    id={id}
                                    checked={options.textureLossless}
                                    onChange={(v) => set({ textureLossless: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="PNG_OPTIMIZE" hidden={format.format !== 'png'}>
                            {(id) => (
                                <Select<number>
                                    id={id}
                                    value={options.pngOptimizeLevel}
                                    options={pngOptimizeLevels.map(
                                        (level) =>
                                            [
                                                level,
                                                level === 0 ? I18.f('PNG_OPTIMIZE_OFF') : `oxipng ${level}`,
                                            ] as const,
                                    )}
                                    onChange={(v) => set({ pngOptimizeLevel: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="KTX2_MODE" hidden={!isKtx2}>
                            {(id) => (
                                <Select<Ktx2Mode>
                                    id={id}
                                    value={options.ktx2Mode}
                                    options={KTX2_MODES}
                                    onChange={(v) => set({ ktx2Mode: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="KTX2_MIPMAPS" hidden={!isKtx2}>
                            {(id) => (
                                <Checkbox
                                    id={id}
                                    checked={options.ktx2Mipmaps}
                                    onChange={(v) => set({ ktx2Mipmaps: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="KTX2_ZSTD" hidden={!isKtx2 || options.ktx2Mode !== 'uastc'}>
                            {(id) => (
                                <Checkbox id={id} checked={options.ktx2Zstd} onChange={(v) => set({ ktx2Zstd: v })} />
                            )}
                        </PropertyRow>
                        <PropertyRow label="PREMULTIPLY_ALPHA" hidden={!isKtx2}>
                            {(id) => (
                                <Checkbox
                                    id={id}
                                    checked={options.premultiplyAlpha}
                                    onChange={(v) => set({ premultiplyAlpha: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="FALLBACK_FORMAT">
                            {(id) => (
                                <Select<PackOptions['fallbackFormat']>
                                    id={id}
                                    value={options.fallbackFormat}
                                    options={[
                                        ['none', I18.f('FALLBACK_NONE')],
                                        ...FALLBACK_FORMATS.filter((item) => item !== format.format).map(
                                            (item) => [item, getTextureFormat(item).label] as const,
                                        ),
                                    ]}
                                    onChange={(v) => set({ fallbackFormat: v })}
                                />
                            )}
                        </PropertyRow>
                        {isKtx2 ? (
                            <tr>
                                <td colSpan={3} className="texture-format-note">
                                    {I18.f('KTX2_NOTE')}
                                </td>
                            </tr>
                        ) : null}
                        <PropertyRow label="REMOVE_FILE_EXT">
                            {(id) => (
                                <Checkbox
                                    id={id}
                                    checked={options.removeFileExtension}
                                    onChange={(v) => set({ removeFileExtension: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="PREPEND_FOLDER">
                            {(id) => (
                                <Checkbox
                                    id={id}
                                    checked={options.prependFolderName}
                                    onChange={(v) => set({ prependFolderName: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="BASE64_EXPORT">
                            {(id) => (
                                <Checkbox
                                    id={id}
                                    checked={options.base64Export}
                                    onChange={(v) => set({ base64Export: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="SCALE">
                            {(id) => (
                                <DraftInput
                                    id={id}
                                    type="number"
                                    min={0}
                                    value={options.scale}
                                    onCommit={(v) => set({ scale: toNumber(v, 1) })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="FILTER">
                            {(id) => (
                                <Select<string>
                                    id={id}
                                    value={options.filter}
                                    options={byType(filters)}
                                    onChange={(v) => set({ filter: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow
                            label="FORMAT"
                            extra={
                                <button
                                    type="button"
                                    className="edit-btn back-800"
                                    aria-label={I18.f('FORMAT')}
                                    style={{ visibility: exporter?.type === 'custom' ? 'visible' : 'hidden' }}
                                    onClick={() => openDialog('editCustomExporter')}
                                ></button>
                            }
                        >
                            {(id) => (
                                <Select<string>
                                    id={id}
                                    value={options.exporter}
                                    options={byType(exporters)}
                                    onChange={changeExporter}
                                />
                            )}
                        </PropertyRow>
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

                        <PropertyRow label="WIDTH">
                            {(id) => (
                                <DraftInput
                                    id={id}
                                    type="number"
                                    min={0}
                                    value={options.width}
                                    onCommit={(v) => set({ width: toNumber(v) })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="HEIGHT">
                            {(id) => (
                                <DraftInput
                                    id={id}
                                    type="number"
                                    min={0}
                                    value={options.height}
                                    onCommit={(v) => set({ height: toNumber(v) })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="FIXED_SIZE">
                            {(id) => (
                                <Checkbox id={id} checked={options.fixedSize} onChange={(v) => set({ fixedSize: v })} />
                            )}
                        </PropertyRow>
                        <PropertyRow label="POWER_OF_TWO">
                            {(id) => (
                                <Checkbox
                                    id={id}
                                    checked={options.powerOfTwo}
                                    onChange={(v) => set({ powerOfTwo: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="PADDING">
                            {(id) => (
                                <DraftInput
                                    id={id}
                                    type="number"
                                    min={0}
                                    live
                                    value={options.padding}
                                    onCommit={(v) => set({ padding: toNumber(v) })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="EXTRUDE">
                            {(id) => (
                                <DraftInput
                                    id={id}
                                    type="number"
                                    min={0}
                                    live
                                    value={options.extrude}
                                    onCommit={(v) => set({ extrude: toNumber(v) })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="ALLOW_ROTATION">
                            {(id) => (
                                <Checkbox
                                    id={id}
                                    checked={options.allowRotation && exporterAllowsRotation}
                                    disabled={!exporterAllowsRotation}
                                    onChange={(v) => set({ allowRotation: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="ALLOW_TRIM">
                            {(id) => (
                                <Checkbox
                                    id={id}
                                    checked={options.allowTrim && exporterAllowsTrim}
                                    disabled={!exporterAllowsTrim}
                                    onChange={(v) => set({ allowTrim: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="TRIM_MODE">
                            {(id) => (
                                <Select<PackOptions['trimMode']>
                                    id={id}
                                    value={options.trimMode}
                                    options={TRIM_MODES}
                                    disabled={!exporterAllowsTrim || !options.allowTrim}
                                    onChange={(v) => set({ trimMode: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="ALPHA_THRESHOLD">
                            {(id) => (
                                <DraftInput
                                    id={id}
                                    type="number"
                                    min={0}
                                    max={255}
                                    value={options.alphaThreshold}
                                    onCommit={(v) => set({ alphaThreshold: toNumber(v) })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="DETECT_IDENTICAL">
                            {(id) => (
                                <Checkbox
                                    id={id}
                                    checked={options.detectIdentical}
                                    onChange={(v) => set({ detectIdentical: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="PACKER">
                            {(id) => (
                                <Select<string>
                                    id={id}
                                    value={options.packer}
                                    options={byType(packers)}
                                    onChange={(v) => set({ packer: v })}
                                />
                            )}
                        </PropertyRow>
                        <PropertyRow label="PACKER_METHOD">
                            {(id) => (
                                <Select<string>
                                    id={id}
                                    value={options.packerMethod}
                                    options={Object.keys(packer?.methods ?? {}).map(
                                        (method) => [method, method] as const,
                                    )}
                                    onChange={(v) => set({ packerMethod: v })}
                                />
                            )}
                        </PropertyRow>
                    </tbody>
                </table>
            </div>
        </div>
    );
}
