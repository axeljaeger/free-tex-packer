import I18 from '../utils/I18';

/** What the app cannot run without. */
function isSupported(): boolean {
    return (
        typeof localStorage !== 'undefined' &&
        typeof FileReader !== 'undefined' &&
        typeof Worker !== 'undefined' &&
        typeof document.createElement('canvas').getContext === 'function'
    );
}

const BROWSERS = [
    { name: 'Google Chrome', href: 'https://www.google.com/chrome/', image: 'chrome' },
    { name: 'Firefox', href: 'https://www.mozilla.org/firefox/', image: 'firefox' },
    { name: 'Opera', href: 'https://www.opera.com/download', image: 'opera' },
    { name: 'Microsoft Edge', href: 'https://www.microsoft.com/edge', image: 'edge' },
] as const;

export default function OldBrowserBlocker() {
    if (isSupported()) return null;

    return (
        <div className="old-browser-shader">
            <div className="old-browser-content">
                {I18.f('OLD_BROWSER_MESSAGE1')}
                <br />
                <br />
                {I18.f('OLD_BROWSER_MESSAGE2')}
                <br />
                <br />
                <br />
                {BROWSERS.map((browser) => (
                    <a key={browser.image} href={browser.href} target="_blank" title={browser.name} rel="noopener">
                        <img src={`static/images/browser/${browser.image}.png`} alt={browser.name} />
                    </a>
                ))}
            </div>
        </div>
    );
}
