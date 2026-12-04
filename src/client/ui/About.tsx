import FileSystem from 'platform/FileSystem';
import { Fragment } from 'react';

import appInfo from '../../../package.json';
import { closeDialog } from '../store/appStore';
import I18, { type MessageKey } from '../utils/I18';

const LIBS = [
    { name: 'React', href: 'https://react.dev' },
    { name: 'Zustand', href: 'https://github.com/pmndrs/zustand' },
    { name: 'JSZip', href: 'https://stuk.github.io/jszip' },
    { name: 'mustache.js', href: 'https://github.com/janl/mustache.js' },
    { name: 'jSquash', href: 'https://github.com/jamsinclair/jSquash' },
    { name: 'Basis Universal', href: 'https://github.com/BinomialLLC/basis_universal' },
    { name: 'MaxRectsBinPack', href: 'https://github.com/06wj/MaxRectsBinPack' },
    { name: 'MaxRectsPacker', href: 'https://www.npmjs.com/package/maxrects-packer' },
] as const;

function Link({ href, children }: { href: string; children: string }) {
    return (
        <a href={href} target="_blank" className="color-800" rel="noopener">
            {children}
        </a>
    );
}

function Row({ label, children }: { label: MessageKey; children: React.ReactNode }) {
    return (
        <tr>
            <td>
                <b>{I18.f(label)}</b>
            </td>
            <td>{children}</td>
        </tr>
    );
}

export default function About() {
    return (
        <div className="about-shader">
            <div className="about-content" role="dialog" aria-modal="true" aria-label={I18.f('ABOUT')}>
                <div className="about-logo"></div>

                <div className="about-app-info">
                    <span className="about-app-name">{appInfo.displayName}</span>
                    <span className="about-app-version">{appInfo.version}</span>
                </div>

                <div>
                    <table>
                        <tbody>
                            <Row label="ABOUT_HOMEPAGE">
                                <Link href={appInfo.url}>{appInfo.url}</Link>
                            </Row>
                            <Row label="ABOUT_SOURCES">
                                <Link href={appInfo.homepage}>{appInfo.homepage}</Link>
                            </Row>
                            <Row label="ABOUT_BUGS">
                                <Link href={appInfo.bugs.url}>{appInfo.bugs.url}</Link>
                            </Row>
                            {FileSystem.native ? (
                                <Row label="ABOUT_WEB">
                                    <Link href={appInfo.webApp}>{appInfo.webApp}</Link>
                                </Row>
                            ) : null}
                            <Row label="ABOUT_LIBS">
                                {LIBS.map((lib) => (
                                    <div key={lib.name}>
                                        <Link href={lib.href}>{lib.name}</Link>
                                    </div>
                                ))}
                            </Row>
                            <tr>
                                <td>
                                    <b>{I18.f('ABOUT_CONTRIBUTORS')}</b>
                                </td>
                                <td className="contributors-list">
                                    {appInfo.contributors.map((contributor, ix) => (
                                        <Fragment key={contributor.name}>
                                            {ix > 0 ? ', ' : null}
                                            <Link href={contributor.homepage}>{contributor.name}</Link>
                                        </Fragment>
                                    ))}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                    <div className="about-controls">
                        <button
                            type="button"
                            className="btn back-600 border-color-gray color-white"
                            onClick={() => closeDialog('about')}
                        >
                            {I18.f('OK')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
