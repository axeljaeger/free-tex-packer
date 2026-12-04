# Free texture packer

![logo](src/client/resources/static/images/pwa/icon-192.png)

Free texture packer creates sprite sheets for your game or site. Rotation, trimming, multipacking, various export formats (json, xml, css, pixi.js, godot, phaser, cocos2d). Sheets as PNG (optionally optimized with oxipng), JPEG, WebP, AVIF or KTX2 (Basis Universal, ETC1S or UASTC, optional mipmaps), all encoded locally with WebAssembly. Zip support. Split sheet tool. Works offline and can be installed as an app (PWA).

![screenshot](docs/screenshot.png)

Web version: [https://axeljaeger.github.io/free-tex-packer/](https://axeljaeger.github.io/free-tex-packer/)

In Chrome or Edge, use **Install app** in the address bar to install the web version as a desktop app (PWA). It works offline afterwards and offers a reload when a new version is available.

This is a modernized fork of [odrick/free-tex-packer](https://github.com/odrick/free-tex-packer) ([free-tex-packer.com](https://free-tex-packer.com)). The Gulp, Grunt and Webpack plugins and the CLI of the original project ([free-tex-packer-cli](https://github.com/odrick/free-tex-packer-cli) and its siblings) still use the original packer, not this code.

## Development

The web app requires Node.js 20.19 or newer.

```sh
npm install
npm start
```

Create and preview the production build with:

```sh
npm run build
npm run preview
```

The production artifact is written to `dist/web` and uses relative asset URLs, so it also works below a GitHub Pages repository path. The build also generates the PWA manifest and service worker (`vite-plugin-pwa`); the service worker is only active in the production build, not in `npm start`.

### Checks

```sh
npm run lint        # Biome: lint + formatting (npm run format fixes formatting)
npm run typecheck   # TypeScript, strict
npm test            # Vitest
npm run test:coverage  # Vitest with coverage; fails below 70 % (core and src/client logic)
npm run check       # all of the above plus the build
npm run e2e         # Playwright smoke test against the production build (run npm run build first)
```

The same checks run in `.github/workflows/ci.yml` on every pull request; the smoke test runs there in Chromium, Firefox and WebKit. Locally, `npx playwright install` downloads the browsers, or `PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome npm run e2e -- --project=chromium` uses an installed Chromium.

### Layout

The repository is an npm workspace:

- `packages/core` (`@free-tex-packer/core`): packers, trimming, filters, sheet splitters, exporters and their Mustache templates, pack options and the `.ftpp` project format. Strict TypeScript without DOM or Node APIs: images are opaque values with a size, and pixel access and drawing go through small hooks, so the same code can later run in a worker or a CLI.
- `packages/codecs` (`@free-tex-packer/codecs`): the WebAssembly encoders behind the core's `TextureCodecs` interface: jSquash for PNG, oxipng, JPEG, WebP and AVIF, and the Basis Universal encoder (via `ktx2-encoder`) for KTX2. Each codec is imported on first use, so the app downloads only the encoder of the chosen format. In Node, pass `nodeWasmProvider` from `src/node.ts`.
- `src/client`: the web app, strict TypeScript and React 19 function components (`ui/`).
    - `store/appStore.ts`: one Zustand store for images, selection, pack options, packed sheets and dialogs. Components read it with `useAppStore(selector)` and change it through the exported actions; there are no singletons or global events.
    - `app/controller.ts`: work outside React. It repacks when images or layout options change (`needsRepack` in `packer/packSheets.ts` lists those options), exports and renders the compression preview.
    - `packer/`: packing, trimming and rendering run in a web worker with OffscreenCanvas (`pack.worker.ts`). Each image goes to the worker once as an ImageBitmap; where the browser cannot render in a worker, the same `packSheets` runs on the main thread.
    - `encoder/`: the texture encoders in a second worker.
    - `locales/`: the translations, one JSON file per language. `en.json` defines the keys (`I18.f` only accepts those) and fills what a translation lacks. Tests check that every key is used, that translations have no other keys and keep the `%s`/`%d` placeholders. A new language needs its file and an entry in `languages.json`.
    - `platform/`: what a shell provides (`types.ts`): dialogs, saving files, native menus. `platform/web` is the browser version; Vite's `platform` alias picks it.

KTX2 needs block-aligned sheets, so with KTX2 selected the packer uses sheet sizes that are multiples of 4 px, a padding of at least 2 px (a 4 px gap, so no compression block holds two sprites) and, with mipmaps, power-of-two sizes. `applyTextureConstraints` in `packages/core/src/textures` does this; the encoder also pads a scaled sheet with transparent pixels when needed. The codec tests read every KTX2 file back with the Basis Universal transcoder that three.js ships.

A fallback format (PNG, JPEG, WebP or AVIF) writes each sheet a second time, padded to the same size as the main image, so one data file serves both; the JSON hash, JSON array and Unreal templates name it in `meta.fallback`. The compression preview in the result view encodes the sheets and decodes them again in the worker: KTX2 with the transcoder inside the Basis encoder module (no extra download), the other formats with the browser's own decoder.

Every exporter template has a snapshot test (`packages/core/src/exporters/__snapshots__`). When you change a template on purpose, update the snapshots with `npx vitest run -u` and review the diff.

### TypeScript

Everything is strict TypeScript (`tsconfig.base.json`, with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`). Biome runs its recommended rules plus the React hook rules, all as errors.

## Deployment

Pushes to `main` run `.github/workflows/deploy-pages.yml`. The workflow installs from `package-lock.json`, builds the web app, and deploys `dist/web` with GitHub's Pages actions. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions** once before the first deployment.

## Desktop app

The original Electron app (Electron 4) has been removed; it is in the Git history before the cleanup that removed it. A Tauri app is planned as its replacement. Until then the web app, installed as a PWA, is the desktop version. A desktop shell plugs in as another folder next to `src/client/platform/web`.

# Custom templates

Free texture packer uses [mustache](http://mustache.github.io/) template engine.

There are 3 objects passed to template:

**rects** (Array) list of sprites for export

| prop             | type    | description                     |
| ---------------- | ------- | ------------------------------- |
| name             | String  | sprite name                     |
| frame            | Object  | frame info (x, y, w, h, hw, hh) |
| rotated          | Boolean | sprite rotation flag            |
| trimmed          | Boolean | sprite trimmed flag             |
| spriteSourceSize | Object  | sprite source size (x, y, w, h) |
| sourceSize       | Object  | original size (w, h)            |
| first            | Boolean | first element in array flag     |
| last             | Boolean | last element in array flag      |

**config** (Object) current export config

| prop          | type    | description                                                                   |
| ------------- | ------- | ----------------------------------------------------------------------------- |
| imageWidth    | Number  | texture width                                                                 |
| imageHeight   | Number  | texture height                                                                |
| scale         | Number  | texture scale                                                                 |
| format        | String  | pixel format: RGBA8888, RGB888 (JPEG), ETC1S or UASTC (KTX2)                  |
| textureFormat | String  | png, jpg, webp, avif or ktx2                                                  |
| imageName     | String  | texture name                                                                  |
| imageFile     | String  | texture file (name with extension)                                            |
| base64Export  | Boolean | base64 export flag                                                            |
| base64Prefix  | String  | prefix for base64 string                                                      |
| imageData     | String  | base64 image data                                                             |
| fallback      | Object  | the fallback image, if one is set: imageFile, format, textureFormat, mime     |
| images        | Array   | every image of the sheet (main first): imageFile, format, textureFormat, mime |

**appInfo** (Object) application info

| prop        | type   | description |
| ----------- | ------ | ----------- |
| displayName | String | App name    |
| version     | String | App version |
| url         | String | App url     |

**Example:**

```
{
  "frames": {
    {{#rects}}
    "{{{name}}}": {
      "frame": {
        "x": {{frame.x}},
        "y": {{frame.y}},
        "w": {{frame.w}},
        "h": {{frame.h}}
      },
      "rotated": {{rotated}},
      "trimmed": {{trimmed}},
      "spriteSourceSize": {
        "x": {{spriteSourceSize.x}},
        "y": {{spriteSourceSize.y}},
        "w": {{spriteSourceSize.w}},
        "h": {{spriteSourceSize.h}}
      },
      "sourceSize": {
        "w": {{sourceSize.w}},
        "h": {{sourceSize.h}}
      },
      "pivot": {
        "x": 0.5,
        "y": 0.5
      }
    }{{^last}},{{/last}}
    {{/rects}}
  },
  "meta": {
    "app": "{{{appInfo.url}}}",
    "version": "{{appInfo.version}}",
    "image": "{{config.imageFile}}",
    "format": "{{config.format}}",
    "size": {
      "w": {{config.imageWidth}},
      "h": {{config.imageHeight}}
    },
    "scale": {{config.scale}}
  }
}
```
