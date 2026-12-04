import Controller from 'platform/Controller';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { STORAGE_LANGUAGE_KEY, startController } from './app/controller';
import { loadCustomExporter } from './app/customExporter';
import { registerPwa } from './pwa';
import { useAppStore } from './store/appStore';
import MainLayout from './ui/MainLayout';
import I18 from './utils/I18';
import Storage from './utils/Storage';

async function run(): Promise<void> {
    Controller.init();

    await I18.load(Storage.loadString(STORAGE_LANGUAGE_KEY));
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
