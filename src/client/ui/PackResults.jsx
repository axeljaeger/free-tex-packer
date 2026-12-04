import React from 'react';
import { Observer, GLOBAL_EVENT } from '../Observer';
import TextureView from './TextureView.jsx';
import SpritesPlayer from './SpritesPlayer.jsx';
import I18 from '../utils/I18';
import APP from '../APP';

function formatBytes(bytes) {
    return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

class PackResults extends React.Component {
    constructor(props) {
        super(props);

        this.textureBackColors = ['grid-back', 'white-back', 'pink-back', 'black-back'];
        this.step = 0.1;

        this.state = {
            packResult: null,
            textureBack: this.textureBackColors[0],
            displayOutline: false,
            selectedImages: [],
            playerVisible: false,
            scale: 1,
            preview: false,
            previews: null,
            previewInfo: '',
        };

        /** Counts preview runs, so a slow, outdated run cannot overwrite a newer one. */
        this.previewRun = 0;

        this.rangeRef = React.createRef();
        this.wheelRef = React.createRef();

        this.setBack = this.setBack.bind(this);
        this.changeOutlines = this.changeOutlines.bind(this);
        this.changeScale = this.changeScale.bind(this);
        this.toggleSpritesPlayer = this.toggleSpritesPlayer.bind(this);
        this.clearSelection = this.clearSelection.bind(this);
        this.handleWheel = this.handleWheel.bind(this);
        this.changePreview = this.changePreview.bind(this);

        Observer.on(GLOBAL_EVENT.PACK_COMPLETE, this.updatePackResult, this);
        Observer.on(GLOBAL_EVENT.PACK_EXPORTER_CHANGED, this.onExportOptionsChanged, this);
        Observer.on(GLOBAL_EVENT.IMAGES_LIST_SELECTED_CHANGED, this.onImagesSelected, this);
    }

    componentDidMount() {
        this.wheelRef.current.addEventListener('wheel', this.handleWheel, { passive: false });
    }

    onImagesSelected(data) {
        this.setState({ selectedImages: data });
    }

    updatePackResult(data) {
        this.setState({ packResult: data, previews: null });
        if (this.state.preview) this.refreshPreview();
    }

    onExportOptionsChanged() {
        // Quality and format changes do not repack; APP takes the new options in the same event, so wait a tick.
        if (this.state.preview) setTimeout(() => this.refreshPreview(), 0);
    }

    changePreview(e) {
        const preview = e.target.checked;
        this.setState({ preview, previews: null, previewInfo: '' });
        if (preview) this.refreshPreview();
    }

    refreshPreview() {
        const run = ++this.previewRun;
        this.setState({ previewInfo: I18.f('PREVIEW_ENCODING') });

        APP.i.previewSheets().then(
            (previews) => {
                if (run !== this.previewRun || !this.state.preview) return;
                const total = previews.reduce((sum, item) => sum + item.byteLength, 0);
                this.setState({
                    previews: previews.map((item) => item.canvas),
                    previewInfo: previews.length ? formatBytes(total) : '',
                });
            },
            (e) => {
                if (run !== this.previewRun) return;
                this.setState({ previews: null, previewInfo: '' });
                Observer.emit(GLOBAL_EVENT.SHOW_MESSAGE, I18.f('EXPORTER_ERROR', e instanceof Error ? e.message : e));
            },
        );
    }

    setBack(e) {
        const classNames = e.target.className.split(' ');
        for (const name of classNames) {
            if (this.textureBackColors.indexOf(name) >= 0) {
                this.setState({ textureBack: name });
                return;
            }
        }
    }

    clearSelection() {
        if (this.state.playerVisible) return;

        Observer.emit(GLOBAL_EVENT.IMAGE_CLEAR_SELECTION, null);
    }

    handleWheel(event) {
        if (!event.ctrlKey) return;

        let value = this.state.scale;
        if (event.deltaY >= 0) {
            if (this.state.scale > 0.1) {
                value = Number((this.state.scale - this.step).toPrecision(2));
                if (value < 0.1) {
                    value = 0.1;
                }
                this.setState({ scale: value });
            }
        } else {
            if (this.state.scale < 2) {
                value = Number((this.state.scale + this.step).toPrecision(2));
                this.setState({ scale: value });
            }
        }

        // update range component
        this.rangeRef.current.value = value;

        event.preventDefault();
        event.stopPropagation();
        return false;
    }

    changeOutlines(e) {
        this.setState({ displayOutline: e.target.checked });
    }

    changeScale(e) {
        this.setState({ scale: Number(e.target.value) });
    }

    toggleSpritesPlayer() {
        this.setState({ playerVisible: !this.state.playerVisible });
    }

    render() {
        let views = [],
            ix = 0;
        if (this.state.packResult) {
            for (const item of this.state.packResult) {
                views.push(
                    <TextureView
                        key={`tex-view-${ix}`}
                        data={item}
                        preview={this.state.preview && this.state.previews ? this.state.previews[ix] : null}
                        scale={this.state.scale}
                        textureBack={this.state.textureBack}
                        selectedImages={this.state.selectedImages}
                        displayOutline={this.state.displayOutline}
                    />,
                );
                ix++;
            }
        }

        return (
            <div className="results-view border-color-gray">
                <div className="results-view-wrapper">
                    <div
                        ref={this.wheelRef}
                        className="results-view-container back-white"
                        onClick={this.clearSelection}
                    >
                        <div className={this.state.playerVisible ? 'block-hidden' : 'block-visible'}>{views}</div>
                        <div className={!this.state.playerVisible ? 'block-hidden' : 'block-visible'}>
                            <SpritesPlayer
                                ref="spritesPlayer"
                                data={this.state.packResult}
                                start={this.state.playerVisible}
                                textureBack={this.state.textureBack}
                            />
                        </div>
                    </div>

                    <div className="results-view-footer back-white border-color-gray">
                        <hr />

                        <table>
                            <tbody>
                                <tr>
                                    {this.textureBackColors.map((name) => {
                                        return (
                                            <td key={`back-color-btn-${name}`}>
                                                <div
                                                    className={
                                                        'btn-back-color ' +
                                                        name +
                                                        (this.state.textureBack === name ? ' selected' : '')
                                                    }
                                                    onClick={this.setBack}
                                                >
                                                    &nbsp;
                                                </div>
                                            </td>
                                        );
                                    })}
                                    <td>{I18.f('DISPLAY_OUTLINES')}</td>
                                    <td>
                                        <input
                                            type="checkbox"
                                            id="result-view-outline"
                                            onChange={this.changeOutlines}
                                        />
                                    </td>
                                    <td title={I18.f('COMPRESSION_PREVIEW_TITLE')}>{I18.f('COMPRESSION_PREVIEW')}</td>
                                    <td title={I18.f('COMPRESSION_PREVIEW_TITLE')}>
                                        <input type="checkbox" id="result-view-preview" onChange={this.changePreview} />
                                        {this.state.previewInfo ? (
                                            <span className="preview-info">{this.state.previewInfo}</span>
                                        ) : null}
                                    </td>
                                    <td>{I18.f('SCALE')}</td>
                                    <td>
                                        <input
                                            ref={this.rangeRef}
                                            type="range"
                                            min="0.1"
                                            max="2"
                                            step={this.step}
                                            defaultValue="1"
                                            onChange={this.changeScale}
                                        />
                                    </td>
                                    <td>
                                        <div
                                            className="btn back-800 border-color-gray color-white"
                                            onClick={this.toggleSpritesPlayer}
                                        >
                                            {I18.f('SHOW_SPRITES')}
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        );
    }
}

export default PackResults;
