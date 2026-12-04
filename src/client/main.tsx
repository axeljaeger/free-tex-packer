import Controller from 'platform/Controller';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { STORAGE_LANGUAGE_KEY, startController } from './app/controller';
import { loadCustomExporter } from './app/customExporter';
import { registerPwa } from './pwa';
import languages from './resources/static/localization/languages.json';
import { useAppStore } from './store/appStore';
import MainLayout from './ui/MainLayout';
import I18 from './utils/I18';
import Storage from './utils/Storage';

function injectCss(path: string): void {
    const el = document.createElement('link');
    el.rel = 'stylesheet';
    el.href = path;
    document.head.appendChild(el);
}

async function run(): Promise<void> {
    Controller.init();
    if (PLATFORM === 'electron') injectCss('static/css/index-electron.css');

    I18.configure({ path: 'static/localization', languages: languages.map((item) => item.lang) });
    I18.init(Storage.loadString(STORAGE_LANGUAGE_KEY));
    await I18.load();
    Controller.updateLocale();
    useAppStore.setState({ locale: I18.currentLocale });

    loadCustomExporter();
    startController();

    const container = document.getElementById('root');
    if (!container) throw new Error('#root is missing');
    createRoot(container).render(
        <StrictMode>
            <MainLayout />
        </StrictMode>,
    );
    registerPwa();
}

void run();
