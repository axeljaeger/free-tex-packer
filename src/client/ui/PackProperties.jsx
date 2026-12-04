import React from 'react';
import ReactDOM from 'react-dom';

import Storage from '../utils/Storage';

import {
    applyPackOptionsDefaults,
    exporters,
    FALLBACK_FORMATS,
    filters,
    getExporterByType,
    getPackerByType,
    getTextureFormat,
    MAX_PNG_OPTIMIZE_LEVEL,
    packers,
    textureFormats,
} from '@free-tex-packer/core';

import I18 from '../utils/I18';

import { Observer, GLOBAL_EVENT } from '../Observer';

import FileSystem from 'platform/FileSystem';

const STORAGE_OPTIONS_KEY = 'pack-options';
const STORAGE_CUSTOM_EXPORTER_KEY = 'custom-exporter';

const pngOptimizeLevels = Array.from({ length: MAX_PNG_OPTIMIZE_LEVEL + 1 }, (_, level) => level);

/** Hides a row that does not apply to the chosen texture format; the input stays mounted for its ref. */
function show(visible) {
    return visible ? undefined : { display: 'none' };
}

let INSTANCE = null;

class PackProperties extends React.Component {
    constructor(props) {
        super(props);

        INSTANCE = this;

        this.onPackerChange = this.onPackerChange.bind(this);
        this.onPropChanged = this.onPropChanged.bind(this);
        this.onExporterChanged = this.onExporterChanged.bind(this);
        this.onExporterPropChanged = this.onExporterPropChanged.bind(this);
        this.forceUpdate = this.forceUpdate.bind(this);
        this.selectSavePath = this.selectSavePath.bind(this);
        this.onTextureFormatChanged = this.onTextureFormatChanged.bind(this);

        this.packOptions = this.loadOptions();
        this.loadCustomExporter();

        this.state = {
            packer: this.packOptions.packer,
            textureFormat: this.packOptions.textureFormat,
            ktx2Mode: this.packOptions.ktx2Mode,
        };
    }

    static get i() {
        return INSTANCE;
    }

    setOptions(data) {
        this.packOptions = this.applyOptionsDefaults(data);
        this.saveOptions();
        this.refreshPackOptions();
        this.emitChanges();
    }

    loadCustomExporter() {
        const data = Storage.load(STORAGE_CUSTOM_EXPORTER_KEY);
        if (data) {
            const exporter = getExporterByType('custom');
            exporter.allowTrim = data.allowTrim;
            exporter.allowRotation = data.allowRotation;
            exporter.fileExt = data.fileExt;
            exporter.content = data.content;
        }
    }

    loadOptions() {
        return this.applyOptionsDefaults(Storage.load(STORAGE_OPTIONS_KEY));
    }

    applyOptionsDefaults(data) {
        return applyPackOptionsDefaults(data);
    }

    saveOptions(force = false) {
        if (PLATFORM === 'web' || force) {
            Storage.save(STORAGE_OPTIONS_KEY, this.packOptions);
        }
    }

    componentDidMount() {
        this.updateEditCustomTemplateButton();
        this.emitChanges();
    }

    updatePackOptions() {
        const data = {};

        data.textureName = ReactDOM.findDOMNode(this.refs.textureName).value;
        data.textureFormat = ReactDOM.findDOMNode(this.refs.textureFormat).value;
        data.textureQuality = Number(ReactDOM.findDOMNode(this.refs.textureQuality).value);
        data.textureLossless = ReactDOM.findDOMNode(this.refs.textureLossless).checked;
        data.pngOptimizeLevel = Number(ReactDOM.findDOMNode(this.refs.pngOptimizeLevel).value);
        data.ktx2Mode = ReactDOM.findDOMNode(this.refs.ktx2Mode).value;
        data.ktx2Mipmaps = ReactDOM.findDOMNode(this.refs.ktx2Mipmaps).checked;
        data.ktx2Zstd = ReactDOM.findDOMNode(this.refs.ktx2Zstd).checked;
        data.premultiplyAlpha = ReactDOM.findDOMNode(this.refs.premultiplyAlpha).checked;
        data.fallbackFormat = ReactDOM.findDOMNode(this.refs.fallbackFormat).value;
        data.removeFileExtension = ReactDOM.findDOMNode(this.refs.removeFileExtension).checked;
        data.prependFolderName = ReactDOM.findDOMNode(this.refs.prependFolderName).checked;
        data.base64Export = ReactDOM.findDOMNode(this.refs.base64Export).checked;
        data.scale = Number(ReactDOM.findDOMNode(this.refs.scale).value);
        data.filter = ReactDOM.findDOMNode(this.refs.filter).value;
        data.exporter = ReactDOM.findDOMNode(this.refs.exporter).value;
        data.fileName = ReactDOM.findDOMNode(this.refs.fileName).value;
        data.savePath = ReactDOM.findDOMNode(this.refs.savePath).value;
        data.width = Number(ReactDOM.findDOMNode(this.refs.width).value) || 0;
        data.height = Number(ReactDOM.findDOMNode(this.refs.height).value) || 0;
        data.fixedSize = ReactDOM.findDOMNode(this.refs.fixedSize).checked;
        data.powerOfTwo = ReactDOM.findDOMNode(this.refs.powerOfTwo).checked;
        data.padding = Number(ReactDOM.findDOMNode(this.refs.padding).value) || 0;
        data.extrude = Number(ReactDOM.findDOMNode(this.refs.extrude).value) || 0;
        data.allowRotation = ReactDOM.findDOMNode(this.refs.allowRotation).checked;
        data.allowTrim = ReactDOM.findDOMNode(this.refs.allowTrim).checked;
        data.trimMode = ReactDOM.findDOMNode(this.refs.trimMode).value;
        data.alphaThreshold = ReactDOM.findDOMNode(this.refs.alphaThreshold).value;
        data.detectIdentical = ReactDOM.findDOMNode(this.refs.detectIdentical).checked;
        data.packer = ReactDOM.findDOMNode(this.refs.packer).value;
        data.packerMethod = ReactDOM.findDOMNode(this.refs.packerMethod).value;

        this.packOptions = this.applyOptionsDefaults(data);
    }

    refreshPackOptions() {
        ReactDOM.findDOMNode(this.refs.textureName).value = this.packOptions.textureName;
        ReactDOM.findDOMNode(this.refs.textureFormat).value = this.packOptions.textureFormat;
        ReactDOM.findDOMNode(this.refs.textureQuality).value = this.packOptions.textureQuality;
        ReactDOM.findDOMNode(this.refs.textureLossless).checked = this.packOptions.textureLossless;
        ReactDOM.findDOMNode(this.refs.pngOptimizeLevel).value = this.packOptions.pngOptimizeLevel;
        ReactDOM.findDOMNode(this.refs.ktx2Mode).value = this.packOptions.ktx2Mode;
        ReactDOM.findDOMNode(this.refs.ktx2Mipmaps).checked = this.packOptions.ktx2Mipmaps;
        ReactDOM.findDOMNode(this.refs.ktx2Zstd).checked = this.packOptions.ktx2Zstd;
        ReactDOM.findDOMNode(this.refs.premultiplyAlpha).checked = this.packOptions.premultiplyAlpha;
        ReactDOM.findDOMNode(this.refs.fallbackFormat).value = this.packOptions.fallbackFormat;
        this.setState({ textureFormat: this.packOptions.textureFormat, ktx2Mode: this.packOptions.ktx2Mode });
        ReactDOM.findDOMNode(this.refs.removeFileExtension).checked = this.packOptions.removeFileExtension;
        ReactDOM.findDOMNode(this.refs.prependFolderName).checked = this.packOptions.prependFolderName;
        ReactDOM.findDOMNode(this.refs.base64Export).checked = this.packOptions.base64Export;
        ReactDOM.findDOMNode(this.refs.scale).value = Number(this.packOptions.scale);
        ReactDOM.findDOMNode(this.refs.filter).value = this.packOptions.filter;
        ReactDOM.findDOMNode(this.refs.exporter).value = this.packOptions.exporter;
        ReactDOM.findDOMNode(this.refs.fileName).value = this.packOptions.fileName;
        ReactDOM.findDOMNode(this.refs.savePath).value = this.packOptions.savePath;
        ReactDOM.findDOMNode(this.refs.width).value = Number(this.packOptions.width) || 0;
        ReactDOM.findDOMNode(this.refs.height).value = Number(this.packOptions.height) || 0;
        ReactDOM.findDOMNode(this.refs.fixedSize).checked = this.packOptions.fixedSize;
        ReactDOM.findDOMNode(this.refs.powerOfTwo).checked = this.packOptions.powerOfTwo;
        ReactDOM.findDOMNode(this.refs.padding).value = Number(this.packOptions.padding) || 0;
        ReactDOM.findDOMNode(this.refs.extrude).value = Number(this.packOptions.extrude) || 0;
        ReactDOM.findDOMNode(this.refs.allowRotation).checked = this.packOptions.allowRotation;
        ReactDOM.findDOMNode(this.refs.allowTrim).checked = this.packOptions.allowTrim;
        ReactDOM.findDOMNode(this.refs.trimMode).value = this.packOptions.trimMode;
        ReactDOM.findDOMNode(this.refs.alphaThreshold).value = this.packOptions.alphaThreshold || 0;
        ReactDOM.findDOMNode(this.refs.detectIdentical).checked = this.packOptions.detectIdentical;
        ReactDOM.findDOMNode(this.refs.packer).value = this.packOptions.packer;
        ReactDOM.findDOMNode(this.refs.packerMethod).value = this.packOptions.packerMethod;
    }

    getPackOptions() {
        const data = Object.assign({}, this.packOptions);
        data.exporter = getExporterByType(data.exporter);
        data.packer = getPackerByType(data.packer);
        return data;
    }

    emitChanges() {
        Observer.emit(GLOBAL_EVENT.PACK_OPTIONS_CHANGED, this.getPackOptions());
    }

    onPackerChange(e) {
        this.setState({ packer: e.target.value });
        this.onPropChanged();
    }

    onPropChanged() {
        this.updatePackOptions();
        this.saveOptions();

        this.emitChanges();
    }

    /**
     * The texture format and KTX2 mipmaps change what the packer must produce
     * (block-aligned, power-of-two sheets with more padding), so they repack.
     */
    onTextureFormatChanged() {
        this.onPropChanged();
        this.setState({ textureFormat: this.packOptions.textureFormat, ktx2Mode: this.packOptions.ktx2Mode });
    }

    onExporterChanged() {
        const exporter = getExporterByType(ReactDOM.findDOMNode(this.refs.exporter).value);
        const allowTrimInput = ReactDOM.findDOMNode(this.refs.allowTrim);
        const allowRotationInput = ReactDOM.findDOMNode(this.refs.allowRotation);

        const doRefresh =
            allowTrimInput.checked !== exporter.allowTrim || allowRotationInput.checked !== exporter.allowRotation;

        allowTrimInput.checked = exporter.allowTrim;
        allowRotationInput.checked = exporter.allowRotation;

        this.updateEditCustomTemplateButton();

        this.onExporterPropChanged();
        if (doRefresh) this.onPropChanged();
    }

    updateEditCustomTemplateButton() {
        const exporter = getExporterByType(ReactDOM.findDOMNode(this.refs.exporter).value);
        ReactDOM.findDOMNode(this.refs.editCustomFormat).style.visibility =
            exporter.type === 'custom' ? 'visible' : 'hidden';
    }

    onExporterPropChanged() {
        this.updatePackOptions();
        this.saveOptions();

        Observer.emit(GLOBAL_EVENT.PACK_EXPORTER_CHANGED, this.getPackOptions());
    }

    forceUpdate(e) {
        if (e) {
            const key = e.keyCode || e.which;
            if (key === 13) this.onPropChanged();
        }
    }

    startExport() {
        Observer.emit(GLOBAL_EVENT.START_EXPORT);
    }

    editCustomExporter() {
        Observer.emit(GLOBAL_EVENT.SHOW_EDIT_CUSTOM_EXPORTER);
    }

    selectSavePath() {
        const dir = FileSystem.selectFolder();
        if (dir) {
            ReactDOM.findDOMNode(this.refs.savePath).value = dir;
            this.onExporterPropChanged();
        }
    }

    render() {
        const exporter = getExporterByType(this.packOptions.exporter);
        const allowRotation = this.packOptions.allowRotation && exporter.allowRotation;
        const exporterRotationDisabled = exporter.allowRotation ? '' : 'disabled';
        const allowTrim = this.packOptions.allowTrim && exporter.allowTrim;
        const exporterTrimDisabled = exporter.allowTrim ? '' : 'disabled';
        const format = getTextureFormat(this.state.textureFormat);
        const isKtx2 = format.format === 'ktx2';

        return (
            <div className="props-list back-white">
                <div className="pack-properties-containter">
                    <table>
                        <tbody>
                            <tr title={I18.f('TEXTURE_NAME_TITLE')}>
                                <td>{I18.f('TEXTURE_NAME')}</td>
                                <td>
                                    <input
                                        ref="textureName"
                                        type="text"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.textureName}
                                        onBlur={this.onExporterPropChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('TEXTURE_FORMAT_TITLE')}>
                                <td>{I18.f('TEXTURE_FORMAT')}</td>
                                <td>
                                    <select
                                        ref="textureFormat"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.textureFormat}
                                        onChange={this.onTextureFormatChanged}
                                    >
                                        {textureFormats.map((item) => (
                                            <option key={`texture-format-${item.format}`} value={item.format}>
                                                {item.label}
                                            </option>
                                        ))}
                                    </select>
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('TEXTURE_QUALITY_TITLE')} style={show(format.hasQuality)}>
                                <td>{I18.f('TEXTURE_QUALITY')}</td>
                                <td>
                                    <input
                                        ref="textureQuality"
                                        type="number"
                                        min="0"
                                        max="100"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.textureQuality}
                                        onBlur={this.onExporterPropChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('TEXTURE_LOSSLESS_TITLE')} style={show(format.hasLossless)}>
                                <td>{I18.f('TEXTURE_LOSSLESS')}</td>
                                <td>
                                    <input
                                        ref="textureLossless"
                                        className="border-color-gray"
                                        type="checkbox"
                                        defaultChecked={this.packOptions.textureLossless ? 'checked' : ''}
                                        onChange={this.onExporterPropChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('PNG_OPTIMIZE_TITLE')} style={show(format.format === 'png')}>
                                <td>{I18.f('PNG_OPTIMIZE')}</td>
                                <td>
                                    <select
                                        ref="pngOptimizeLevel"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.pngOptimizeLevel}
                                        onChange={this.onExporterPropChanged}
                                    >
                                        {pngOptimizeLevels.map((level) => (
                                            <option key={`png-optimize-${level}`} value={level}>
                                                {level === 0 ? I18.f('PNG_OPTIMIZE_OFF') : `oxipng ${level}`}
                                            </option>
                                        ))}
                                    </select>
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('KTX2_MODE_TITLE')} style={show(isKtx2)}>
                                <td>{I18.f('KTX2_MODE')}</td>
                                <td>
                                    <select
                                        ref="ktx2Mode"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.ktx2Mode}
                                        onChange={this.onTextureFormatChanged}
                                    >
                                        <option value="etc1s">ETC1S</option>
                                        <option value="uastc">UASTC</option>
                                    </select>
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('KTX2_MIPMAPS_TITLE')} style={show(isKtx2)}>
                                <td>{I18.f('KTX2_MIPMAPS')}</td>
                                <td>
                                    <input
                                        ref="ktx2Mipmaps"
                                        className="border-color-gray"
                                        type="checkbox"
                                        defaultChecked={this.packOptions.ktx2Mipmaps ? 'checked' : ''}
                                        onChange={this.onTextureFormatChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr
                                title={I18.f('KTX2_ZSTD_TITLE')}
                                style={show(isKtx2 && this.state.ktx2Mode === 'uastc')}
                            >
                                <td>{I18.f('KTX2_ZSTD')}</td>
                                <td>
                                    <input
                                        ref="ktx2Zstd"
                                        className="border-color-gray"
                                        type="checkbox"
                                        defaultChecked={this.packOptions.ktx2Zstd ? 'checked' : ''}
                                        onChange={this.onExporterPropChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('PREMULTIPLY_ALPHA_TITLE')} style={show(isKtx2)}>
                                <td>{I18.f('PREMULTIPLY_ALPHA')}</td>
                                <td>
                                    <input
                                        ref="premultiplyAlpha"
                                        className="border-color-gray"
                                        type="checkbox"
                                        defaultChecked={this.packOptions.premultiplyAlpha ? 'checked' : ''}
                                        onChange={this.onExporterPropChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('FALLBACK_FORMAT_TITLE')}>
                                <td>{I18.f('FALLBACK_FORMAT')}</td>
                                <td>
                                    <select
                                        ref="fallbackFormat"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.fallbackFormat}
                                        onChange={this.onExporterPropChanged}
                                    >
                                        <option value="none">{I18.f('FALLBACK_NONE')}</option>
                                        {FALLBACK_FORMATS.filter((item) => item !== format.format).map((item) => (
                                            <option key={`fallback-format-${item}`} value={item}>
                                                {getTextureFormat(item).label}
                                            </option>
                                        ))}
                                    </select>
                                </td>
                                <td></td>
                            </tr>
                            <tr style={show(isKtx2)}>
                                <td colSpan="3" className="texture-format-note">
                                    {I18.f('KTX2_NOTE')}
                                </td>
                            </tr>
                            <tr title={I18.f('REMOVE_FILE_EXT_TITLE')}>
                                <td>{I18.f('REMOVE_FILE_EXT')}</td>
                                <td>
                                    <input
                                        ref="removeFileExtension"
                                        className="border-color-gray"
                                        type="checkbox"
                                        defaultChecked={this.packOptions.removeFileExtension ? 'checked' : ''}
                                        onChange={this.onExporterPropChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('PREPEND_FOLDER_TITLE')}>
                                <td>{I18.f('PREPEND_FOLDER')}</td>
                                <td>
                                    <input
                                        ref="prependFolderName"
                                        className="border-color-gray"
                                        type="checkbox"
                                        defaultChecked={this.packOptions.prependFolderName ? 'checked' : ''}
                                        onChange={this.onExporterPropChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('BASE64_EXPORT_TITLE')}>
                                <td>{I18.f('BASE64_EXPORT')}</td>
                                <td>
                                    <input
                                        ref="base64Export"
                                        className="border-color-gray"
                                        type="checkbox"
                                        defaultChecked={this.packOptions.base64Export ? 'checked' : ''}
                                        onChange={this.onExporterPropChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('SCALE_TITLE')}>
                                <td>{I18.f('SCALE')}</td>
                                <td>
                                    <input
                                        ref="scale"
                                        type="number"
                                        min="0"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.scale}
                                        onBlur={this.onPropChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('FILTER_TITLE')}>
                                <td>{I18.f('FILTER')}</td>
                                <td>
                                    <select
                                        ref="filter"
                                        className="border-color-gray"
                                        onChange={this.onExporterChanged}
                                        defaultValue={this.packOptions.filter}
                                    >
                                        {filters.map((node) => {
                                            return (
                                                <option key={`filter-${node.type}`} defaultValue={node.type}>
                                                    {node.type}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('FORMAT_TITLE')}>
                                <td>{I18.f('FORMAT')}</td>
                                <td>
                                    <select
                                        ref="exporter"
                                        className="border-color-gray"
                                        onChange={this.onExporterChanged}
                                        defaultValue={this.packOptions.exporter}
                                    >
                                        {exporters.map((node) => {
                                            return (
                                                <option key={`exporter-${node.type}`} defaultValue={node.type}>
                                                    {node.type}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </td>
                                <td>
                                    <div
                                        className="edit-btn back-800"
                                        ref="editCustomFormat"
                                        onClick={this.editCustomExporter}
                                    ></div>
                                </td>
                            </tr>
                            <tr title={I18.f('FILE_NAME_TITLE')} style={{ display: PLATFORM === 'web' ? '' : 'none' }}>
                                <td>{I18.f('FILE_NAME')}</td>
                                <td>
                                    <input
                                        ref="fileName"
                                        className="border-color-gray"
                                        type="text"
                                        defaultValue={this.packOptions.fileName}
                                        onBlur={this.onExporterPropChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr
                                title={I18.f('SAVE_PATH_TITLE')}
                                style={{ display: PLATFORM === 'electron' ? '' : 'none' }}
                            >
                                <td>{I18.f('SAVE_PATH')}</td>
                                <td>
                                    <input
                                        ref="savePath"
                                        className="border-color-gray"
                                        type="text"
                                        defaultValue={this.packOptions.savePath}
                                        onBlur={this.onExporterPropChanged}
                                    />
                                </td>
                                <td>
                                    <div className="folder-btn back-800" onClick={this.selectSavePath}></div>
                                </td>
                            </tr>
                            <tr>
                                <td colSpan="3" className="center-align">
                                    <div
                                        className="btn back-800 border-color-gray color-white"
                                        onClick={this.startExport}
                                    >
                                        {I18.f('EXPORT')}
                                    </div>
                                </td>
                            </tr>

                            <tr title={I18.f('WIDTH_TITLE')}>
                                <td>{I18.f('WIDTH')}</td>
                                <td>
                                    <input
                                        ref="width"
                                        type="number"
                                        min="0"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.width}
                                        onBlur={this.onPropChanged}
                                        onKeyDown={this.forceUpdate}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('HEIGHT_TITLE')}>
                                <td>{I18.f('HEIGHT')}</td>
                                <td>
                                    <input
                                        ref="height"
                                        type="number"
                                        min="0"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.height}
                                        onBlur={this.onPropChanged}
                                        onKeyDown={this.forceUpdate}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('FIXED_SIZE_TITLE')}>
                                <td>{I18.f('FIXED_SIZE')}</td>
                                <td>
                                    <input
                                        ref="fixedSize"
                                        type="checkbox"
                                        className="border-color-gray"
                                        onChange={this.onPropChanged}
                                        defaultChecked={this.packOptions.fixedSize ? 'checked' : ''}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('POWER_OF_TWO_TITLE')}>
                                <td>{I18.f('POWER_OF_TWO')}</td>
                                <td>
                                    <input
                                        ref="powerOfTwo"
                                        type="checkbox"
                                        className="border-color-gray"
                                        onChange={this.onPropChanged}
                                        defaultChecked={this.packOptions.powerOfTwo ? 'checked' : ''}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('PADDING_TITLE')}>
                                <td>{I18.f('PADDING')}</td>
                                <td>
                                    <input
                                        ref="padding"
                                        type="number"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.padding}
                                        min="0"
                                        onInput={this.onPropChanged}
                                        onKeyDown={this.forceUpdate}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('EXTRUDE_TITLE')}>
                                <td>{I18.f('EXTRUDE')}</td>
                                <td>
                                    <input
                                        ref="extrude"
                                        type="number"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.extrude}
                                        min="0"
                                        onInput={this.onPropChanged}
                                        onKeyDown={this.forceUpdate}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('ALLOW_ROTATION_TITLE')}>
                                <td>{I18.f('ALLOW_ROTATION')}</td>
                                <td>
                                    <input
                                        ref="allowRotation"
                                        type="checkbox"
                                        className="border-color-gray"
                                        onChange={this.onPropChanged}
                                        defaultChecked={allowRotation ? 'checked' : ''}
                                        disabled={exporterRotationDisabled}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('ALLOW_TRIM_TITLE')}>
                                <td>{I18.f('ALLOW_TRIM')}</td>
                                <td>
                                    <input
                                        ref="allowTrim"
                                        type="checkbox"
                                        className="border-color-gray"
                                        onChange={this.onPropChanged}
                                        defaultChecked={allowTrim ? 'checked' : ''}
                                        disabled={exporterTrimDisabled}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('TRIM_MODE_TITLE')}>
                                <td>{I18.f('TRIM_MODE')}</td>
                                <td>
                                    <select
                                        ref="trimMode"
                                        className="border-color-gray"
                                        onChange={this.onPropChanged}
                                        defaultValue={this.packOptions.trimMode}
                                        disabled={exporterTrimDisabled || !this.packOptions.allowTrim}
                                    >
                                        <option value="trim">trim</option>
                                        <option value="crop">crop</option>
                                    </select>
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('ALPHA_THRESHOLD_TITLE')}>
                                <td>{I18.f('ALPHA_THRESHOLD')}</td>
                                <td>
                                    <input
                                        ref="alphaThreshold"
                                        type="number"
                                        className="border-color-gray"
                                        defaultValue={this.packOptions.alphaThreshold}
                                        min="0"
                                        max="255"
                                        onBlur={this.onPropChanged}
                                        onKeyDown={this.forceUpdate}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('DETECT_IDENTICAL_TITLE')}>
                                <td>{I18.f('DETECT_IDENTICAL')}</td>
                                <td>
                                    <input
                                        ref="detectIdentical"
                                        type="checkbox"
                                        className="border-color-gray"
                                        onChange={this.onPropChanged}
                                        defaultChecked={this.packOptions.detectIdentical ? 'checked' : ''}
                                    />
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('PACKER_TITLE')}>
                                <td>{I18.f('PACKER')}</td>
                                <td>
                                    <select
                                        ref="packer"
                                        className="border-color-gray"
                                        onChange={this.onPackerChange}
                                        defaultValue={this.packOptions.packer}
                                    >
                                        {packers.map((node) => {
                                            return (
                                                <option key={`packer-${node.type}`} defaultValue={node.type}>
                                                    {node.type}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </td>
                                <td></td>
                            </tr>
                            <tr title={I18.f('PACKER_METHOD_TITLE')}>
                                <td>{I18.f('PACKER_METHOD')}</td>
                                <td>
                                    <PackerMethods
                                        ref="packerMethod"
                                        packer={this.state.packer}
                                        defaultMethod={this.packOptions.packerMethod}
                                        handler={this.onPropChanged}
                                    />
                                </td>
                                <td></td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        );
    }
}

class PackerMethods extends React.Component {
    render() {
        const packer = getPackerByType(this.props.packer);

        if (!packer) {
            throw new Error(`Unknown packer ${this.props.packer}`);
        }

        const items = [];

        const methods = Object.keys(packer.methods);
        for (const item of methods) {
            items.push(
                <option value={item} key={`packer-method-${item}`}>
                    {item}
                </option>,
            );
        }

        return (
            <select onChange={this.props.handler} className="border-color-gray" defaultValue={this.props.defaultMethod}>
                {items}
            </select>
        );
    }
}

export default PackProperties;
