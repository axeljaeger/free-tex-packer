# Free texture packer

![logo](src/client/resources/static/images/pwa/icon-192.png)

Free texture packer creates sprite sheets for your game or site. Rotation, trimming, multipacking, various export formats (json, xml, css, pixi.js, godot, phaser, cocos2d). Sheets as PNG (optionally optimized with oxipng), JPEG, WebP, AVIF or KTX2 (Basis Universal, ETC1S or UASTC, optional mipmaps), all encoded locally with WebAssembly. Zip support. Split sheet tool. Works offline and can be installed as an app (PWA).

![screenshot](docs/screenshot.png)

Web version: [https://axeljaeger.github.io/free-tex-packer/](https://axeljaeger.github.io/free-tex-packer/)

In Chrome or Edge, use **Install app** in the address bar to install the web version as a desktop app (PWA). It works offline afterwards and offers a reload when a new version is available.

This is a modernized fork of [odrick/free-tex-packer](https://github.com/odrick/free-tex-packer) ([free-tex-packer.com](https://free-tex-packer.com)). The fork has its own command line interface (see [CLI](#cli)), built on the same core as the web app. The Gulp, Grunt and Webpack plugins of the original project still use the original packer, not this code.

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
npm run check       # all of the above plus the builds of the app and the CLI
npm run e2e         # Playwright smoke test against the production build (run npm run build first)
```

The same checks run in `.github/workflows/ci.yml` on every pull request; the smoke test runs there in Chromium, Firefox and WebKit. Locally, `npx playwright install` downloads the browsers, or `PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome npm run e2e -- --project=chromium` uses an installed Chromium.

### Layout

The repository is an npm workspace:

- `packages/core` (`@free-tex-packer/core`): packers, trimming, filters, sheet splitters, exporters and their Mustache templates, pack options and the `.ftpp` project format. Strict TypeScript without DOM or Node APIs: images are opaque values with a size, and pixel access and drawing go through small hooks, so the same code runs in the page, in workers and in the CLI. `pipeline.ts` holds the export steps they share.
- `packages/cli` (`@free-tex-packer/cli`): the command line interface, see [CLI](#cli).
- `packages/codecs` (`@free-tex-packer/codecs`): the WebAssembly encoders behind the core's `TextureCodecs` interface: jSquash for PNG, oxipng, JPEG, WebP and AVIF, and the Basis Universal encoder (via `ktx2-encoder`) for KTX2. Each codec is imported on first use, so the app downloads only the encoder of the chosen format. `decodeImage` reads PNG, JPEG, WebP and AVIF files without a browser. In Node, pass `nodeWasmProvider` from `@free-tex-packer/codecs/node`.
- `src/client`: the web app, strict TypeScript and React 19 function components (`ui/`).
    - `store/appStore.ts`: one Zustand store for images, selection, pack options, packed sheets and dialogs. Components read it with `useAppStore(selector)` and change it through the exported actions; there are no singletons or global events.
    - `app/controller.ts`: work outside React. It repacks when images or layout options change (`needsRepack` in `packer/packSheets.ts` lists those options), exports and renders the compression preview.
    - `packer/`: packing, trimming and rendering run in a web worker with OffscreenCanvas (`pack.worker.ts`). Each image goes to the worker once as an ImageBitmap; where the browser cannot render in a worker, the same `packSheets` runs on the main thread.
    - `encoder/`: the texture encoders in a second worker.
    - `locales/`: the translations, one JSON file per language. `en.json` defines the keys (`I18.f` only accepts those) and fills what a translation lacks. Tests check that every key is used, that translations have no other keys and keep the `%s`/`%d` placeholders. A new language needs its file and an entry in `languages.json`.
    - `platform/`: what a shell provides (`types.ts`): dialogs, saving files, native menus. `platform/web` is the browser version; Vite's `platform` alias picks it.

KTX2 needs block-aligned sheets, so with KTX2 selected the packer uses sheet sizes that are multiples of 4 px, a padding of at least 2 px (a 4 px gap, so no compression block holds two sprites) and, with mipmaps, power-of-two sizes. `applyTextureConstraints` in `packages/core/src/textures` does this; the encoder also pads a scaled sheet with transparent pixels when needed. The codec tests read every KTX2 file back with the Basis Universal transcoder that three.js ships.

### Which engines load the KTX2 files

The `ktx2` field of each exporter (`packages/core/src/exporters/list.ts`) records this; the app shows a note and the CLI a warning when the chosen exporter does not fit. Checked in December 2026; "tested" means that exported sheets were loaded in Chromium, the rest is from the documentation.

| Exporter                       | KTX2                   | Details                                                                                                                                                                                                                                                                                                              |
| ------------------------------ | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pixi.js                        | with loader            | Tested with 8.24, ETC1S, UASTC and mipmaps. Add `import 'pixi.js/ktx2'` before `Assets.load`. Leave "Premultiply alpha" off, PixiJS multiplies again and half-transparent pixels get too dark. By default it loads the transcoder from jsDelivr; `setKTXTranscoderPath` changes that.                                |
| Spine                          | depends on the runtime | Tested: spine-pixi-v8 4.3 loads the atlas and its page with the same import. Other runtimes load images with their own engine.                                                                                                                                                                                       |
| Godot (atlas, tileset)         | yes                    | Not tested. Godot 4 [imports KTX](https://docs.godotengine.org/en/stable/tutorials/assets_pipeline/importing_images.html) (2D images); the `.tpsheet` importer is a separate plugin.                                                                                                                                 |
| Unity3D                        | with package           | Not tested. [KTX for Unity](https://docs.unity3d.com/Packages/com.unity.cloud.ktx@3.6/manual/index.html) loads the texture; its manual shows sprites built in code with `Sprite.Create`, not through a `.tpsheet`. Its textures are upside down unless encoded with a flipped Y axis, which this packer does not do. |
| JSON, XML, custom              | depends                | Whatever reads the file needs a KTX2 loader, such as `KTX2Loader` in three.js.                                                                                                                                                                                                                                       |
| Phaser (hash, array), Phaser 3 | no                     | Tested with 3.90 and 4.3. The compressed texture loader reads KTX 1 and PVR only and rejects KTX2.                                                                                                                                                                                                                   |
| css                            | no                     | Tested: Chromium does not decode KTX2 images.                                                                                                                                                                                                                                                                        |
| UnrealEngine                   | no                     | Not in the [list of import formats](https://dev.epicgames.com/documentation/en-us/unreal-engine/textures-in-unreal-engine).                                                                                                                                                                                          |
| cocos2d                        | no                     | Not in cocos2d-x's [`Image::Format`](https://cocos2d-x.org/reference/native-cpp/V3.4/de/d97/classcocos2d_1_1_image.html).                                                                                                                                                                                            |
| Starling                       | no                     | [Compressed textures are ATF](https://books.openfl.org/starling-manual/advanced-topics/atf-textures.html).                                                                                                                                                                                                           |
| Egret2D                        | no                     | Its [KTX support](https://www.sohu.com/a/317064973_392093) is for ETC1 and PVRTC files; KTX2 is not mentioned.                                                                                                                                                                                                                                                  |
| UIKit                          | no                     | Apple documents KTX for [`MTKTextureLoader`](https://developer.apple.com/documentation/metalkit/mtktextureloader), but not KTX2.                                                                                                                                                                                     |

A fallback format (PNG, JPEG, WebP or AVIF) writes each sheet a second time, padded to the same size as the main image, so one data file serves both; the JSON hash, JSON array and Unreal templates name it in `meta.fallback`. The compression preview in the result view encodes the sheets and decodes them again in the worker: KTX2 with the transcoder inside the Basis encoder module (no extra download), the other formats with the browser's own decoder.

Every exporter template has a snapshot test (`packages/core/src/exporters/__snapshots__`). When you change a template on purpose, update the snapshots with `npx vitest run -u` and review the diff.

### TypeScript

Everything is strict TypeScript (`tsconfig.base.json`, with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`). Biome runs its recommended rules plus the React hook rules, all as errors.

## CLI

`packages/cli` packs sprite sheets from the command line, with the same core, exporters and encoders as the web app. It replaces the original [free-tex-packer-cli](https://github.com/odrick/free-tex-packer-cli) and accepts its options (`--project`, `--output`, `--help`, `--version`).

```sh
npm run build:cli
node packages/cli/dist/cli.js --project game.ftpp --output build/atlas
node packages/cli/dist/cli.js sprites/ --exporter "Phaser 3" --texture-format webp --texture-quality 90
node packages/cli/dist/cli.js --help    # every option; --list shows exporters, packers, formats and filters
```

- **Input**: a project file (`.ftpp`, any version the app wrote, including the `{ name, path }` image entries of the Electron app), images and folders named on the command line, or both. Folders are searched recursively for PNG, JPEG, WebP and AVIF; sprites in a folder are named `<folder>/<path inside>`, as in the app. Relative paths in a project are relative to the project file.
- **Pack options**: every key of `packOptions` is also a flag in kebab case (`textureName` → `--texture-name`, `allowTrim` → `--allow-trim` / `--no-allow-trim`) and overrides the project. Names of exporters, packers and methods match without regard to case and punctuation (`--exporter phaser3`). `--custom-template file.json.mst` renders the data file with your own template.
- **Output**: `--output`, else the project's `savePath`, else the project's folder, else the current folder. Per sheet an image, the fallback image if one is set, and the data file; several sheets are numbered (`texture-0`, `texture-1`).
- **Exit code**: 0 on success, 1 on any problem (missing images, unreadable files, a sprite that does not fit). Everything is packed and encoded in memory first, so a failed run writes nothing. Unknown options are ignored with a warning, as the original CLI ignored them.

Rendering uses a small software rasterizer in the core (`PixelCanvas` and `scalePixels` in `packages/core/src/raster.ts`) instead of a canvas, and images are decoded with the jSquash WebAssembly decoders. `npm run build:cli` bundles the CLI with the core and codecs into `packages/cli/dist/cli.js`; the npm packages they use stay in `node_modules`.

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
