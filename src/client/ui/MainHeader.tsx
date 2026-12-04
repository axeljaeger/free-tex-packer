import appInfo from '../../../package.json';
import { setLocale } from '../app/controller';
import languages from '../resources/static/localization/languages.json';
import { openDialog } from '../store/appStore';
import I18 from '../utils/I18';

export default function MainHeader() {
    return (
        <div className="main-header back-900 color-white">
            <div className="main-header-app-name">
                <img src="static/images/logo.png" alt="" />
                {appInfo.displayName} {appInfo.version}
            </div>

            <button
                type="button"
                className="main-header-about"
                onClick={() => openDialog('about')}
                aria-label={I18.f('ABOUT')}
            >
                ?
            </button>

            <div className="main-header-language border-color-gray">
                {I18.f('LANGUAGE')}
                <select
                    aria-label={I18.f('LANGUAGE')}
                    value={I18.currentLocale}
                    onChange={(e) => void setLocale(e.target.value)}
                >
                    {languages.map((item) => (
                        <option key={`localization_${item.lang}`} value={item.lang}>
                            {item.name}
                        </option>
                    ))}
                </select>
            </div>

            <div className="main-header-controls">
                <button
                    type="button"
                    className="btn back-700 border-color-gray color-white"
                    onClick={() => openDialog('sheetSplitter')}
                >
                    {I18.f('SPLITTER')}
                </button>
            </div>
        </div>
    );
}
