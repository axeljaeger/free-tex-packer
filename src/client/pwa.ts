import { registerSW } from 'virtual:pwa-register';

import { GLOBAL_EVENT, Observer } from './Observer';
import I18 from './utils/I18';

let registered = false;

/**
 * Registers the service worker that makes the web app installable and
 * usable offline. When a new version has been downloaded, the user is
 * asked before the page reloads into it.
 */
export function registerPwa(): void {
    if (registered || PLATFORM !== 'web' || !('serviceWorker' in navigator)) return;
    registered = true;

    const updateSW = registerSW({
        onNeedRefresh() {
            Observer.emit(GLOBAL_EVENT.SHOW_MESSAGE, I18.f('PWA_UPDATE_AVAILABLE'), {
                reload: { caption: I18.f('PWA_RELOAD'), callback: () => void updateSW(true) },
                later: { caption: I18.f('PWA_LATER') },
            });
        },
    });
}
