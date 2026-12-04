import { closeMessage, type Message, type MessageButton } from '../store/appStore';
import I18 from '../utils/I18';

export default function MessageBox({ message }: { message: Message }) {
    const buttons: readonly MessageButton[] = message.buttons.length ? message.buttons : [{ caption: I18.f('OK') }];

    return (
        <div className="message-box-wrapper">
            <div className="message-box-window" role="alertdialog" aria-modal="true">
                <div className="message-box-content">{message.content}</div>
                <div className="message-box-buttons">
                    {buttons.map((button) => (
                        <button
                            key={button.caption}
                            type="button"
                            className="btn back-600 border-color-gray color-white"
                            onClick={() => {
                                closeMessage();
                                button.callback?.();
                            }}
                        >
                            {button.caption}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
