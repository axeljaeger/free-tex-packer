import { useAppStore } from '../store/appStore';
import About from './About';
import EditCustomExporter from './EditCustomExporter';
import ImagesList from './ImagesList';
import MainHeader from './MainHeader';
import MessageBox from './MessageBox';
import OldBrowserBlocker from './OldBrowserBlocker';
import PackProperties from './PackProperties';
import PackResults from './PackResults';
import ProcessingShader from './ProcessingShader';
import SheetSplitter from './SheetSplitter';
import Updater from './Updater';

export default function MainLayout() {
    // Strings come from I18, not from props: reading the locale re-renders the whole UI when it changes.
    useAppStore((state) => state.locale);
    const dialogs = useAppStore((state) => state.dialogs);
    const updater = useAppStore((state) => state.updater);
    const shader = useAppStore((state) => state.shader);
    const message = useAppStore((state) => state.message);

    return (
        <div className="main-wrapper">
            <MainHeader />

            <div className="main-layout border-color-gray">
                <ImagesList />
                <PackProperties />
                <PackResults />
                <OldBrowserBlocker />
                {dialogs.about ? <About /> : null}
                {dialogs.editCustomExporter ? <EditCustomExporter /> : null}
                {dialogs.sheetSplitter ? <SheetSplitter /> : null}
                {updater ? <Updater data={updater} /> : null}
                {shader.visible ? <ProcessingShader text={shader.text} /> : null}
                {message ? <MessageBox message={message} /> : null}
            </div>
        </div>
    );
}
