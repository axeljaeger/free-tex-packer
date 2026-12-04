import React from 'react';
import ReactDOM from 'react-dom';
import { Observer, GLOBAL_EVENT } from '../Observer';

class TextureView extends React.Component {
    constructor(props) {
        super(props);

        this.onViewClick = this.onViewClick.bind(this);
    }

    componentDidMount() {
        this.updateView();
    }

    componentDidUpdate() {
        this.updateView();
    }

    updateView() {
        const view = ReactDOM.findDOMNode(this.refs.view);
        if (view) {
            view.width = this.props.data.buffer.width;
            view.height = this.props.data.buffer.height;

            view.style.width = `${Math.floor(view.width * this.props.scale)}px`;
            view.style.height = `${Math.floor(view.height * this.props.scale)}px`;

            const ctx = view.getContext('2d');

            ctx.clearRect(0, 0, view.width, view.height);

            if (this.props.selectedImages.length) {
                ctx.globalAlpha = 0.35;
            }

            // With the compression preview on, show the sheet as it looks after encoding and decoding.
            const source = this.props.preview || this.props.data.buffer;
            ctx.drawImage(source, 0, 0, view.width, view.height, 0, 0, view.width, view.height);

            if (this.props.displayOutline) {
                for (const item of this.props.data.data) {
                    if (!item.cloned) {
                        this.drawOutline(ctx, item);
                    }
                }
            }

            ctx.globalAlpha = 1;

            for (const item of this.props.data.data) {
                if (
                    this.props.selectedImages.indexOf(item.file) >= 0 ||
                    this.props.selectedImages.indexOf(item.originalFile) >= 0
                ) {
                    const frame = item.frame;

                    let w = frame.w,
                        h = frame.h;
                    if (item.rotated) {
                        w = frame.h;
                        h = frame.w;
                    }

                    ctx.clearRect(frame.x, frame.y, w, h);
                    ctx.drawImage(source, frame.x, frame.y, w, h, frame.x, frame.y, w, h);

                    if (this.props.displayOutline) this.drawOutline(ctx, item);

                    ctx.beginPath();

                    if (ctx.setLineDash) ctx.setLineDash([4, 2]);
                    ctx.strokeStyle = '#000';
                    ctx.lineWidth = 1;
                    ctx.rect(frame.x, frame.y, w, h);

                    ctx.stroke();
                }
            }

            const back = ReactDOM.findDOMNode(this.refs.back);
            back.className = `texture-view ${this.props.textureBack}`;
        }
    }

    drawOutline(ctx, item) {
        const frame = item.frame;
        let w = frame.w,
            h = frame.h;
        if (item.rotated) {
            w = frame.h;
            h = frame.w;
        }

        ctx.strokeStyle = '#00F';
        ctx.fillStyle = 'rgba(0,0,255,0.25)';
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.fillRect(frame.x, frame.y, w, h);
        ctx.rect(frame.x, frame.y, w, h);
        ctx.moveTo(frame.x, frame.y);
        ctx.lineTo(frame.x + w, frame.y + h);
        ctx.stroke();
    }

    onViewClick(e) {
        let selectedItem = null;

        const canvas = ReactDOM.findDOMNode(this.refs.view);
        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / this.props.scale;
        const y = (e.clientY - rect.top) / this.props.scale;

        for (const item of this.props.data.data) {
            let w = item.frame.w;
            let h = item.frame.h;
            if (item.rotated) {
                w = item.frame.h;
                h = item.frame.w;
            }

            if (x >= item.frame.x && x < item.frame.x + w && y >= item.frame.y && y < item.frame.y + h) {
                selectedItem = item;
                break;
            }
        }

        if (selectedItem) {
            Observer.emit(GLOBAL_EVENT.IMAGE_ITEM_SELECTED, {
                isFolder: false,
                path: selectedItem.file,
                ctrlKey: e.ctrlKey || e.shiftKey,
                shiftKey: false,
            });

            this.selectCloned(selectedItem);
        }

        e.preventDefault();
        e.stopPropagation();
        return false;
    }

    selectCloned(selectedItem) {
        for (const item of this.props.data.data) {
            if (item.cloned && item.file === selectedItem.file) {
                Observer.emit(GLOBAL_EVENT.IMAGE_ITEM_SELECTED, {
                    isFolder: false,
                    path: item.originalFile,
                    ctrlKey: true,
                    shiftKey: false,
                });
            }
        }
    }

    render() {
        return (
            <div ref="back" className="texture-view">
                <canvas ref="view" onClick={this.onViewClick}>
                    {' '}
                </canvas>
            </div>
        );
    }
}

export default TextureView;
