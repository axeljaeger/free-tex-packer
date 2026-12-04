# Free texture packer

![logo](https://raw.githubusercontent.com/odrick/free-tex-packer/master/electron/build/icons/96x96.png)

#

Free texture packer creates sprite sheets for you game or site. Rotation, trimming, multipacking, various export formats (json, xml, css, pixi.js, godot, phaser, cocos2d). Zip support. Split sheet tool. Works offline and can be installed as an app (PWA).

![screenshot](https://free-tex-packer.com/wp-content/uploads/2019/01/screenshot.png)

Homepage: [https://free-tex-packer.com](https://free-tex-packer.com)

Web version: [https://axeljaeger.github.io/free-tex-packer/](https://axeljaeger.github.io/free-tex-packer/)

In Chrome or Edge, use **Install app** in the address bar to install the web version as a desktop app (PWA). It works offline afterwards and offers a reload when a new version is available.

Gulp module: [https://github.com/odrick/gulp-free-tex-packer](https://github.com/odrick/gulp-free-tex-packer)

Grunt plugin: [https://github.com/odrick/grunt-free-tex-packer](https://github.com/odrick/grunt-free-tex-packer)

Webpack plugin: [https://github.com/odrick/webpack-free-tex-packer](https://github.com/odrick/webpack-free-tex-packer)

CLI: [https://github.com/odrick/free-tex-packer-cli](https://github.com/odrick/free-tex-packer-cli)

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
npm run test:coverage  # Vitest with coverage; fails below 70 % in packages/core
npm run check       # all of the above plus the build
```

The same checks run in `.github/workflows/ci.yml` on every pull request.

### Layout

The repository is an npm workspace:

- `packages/core` (`@free-tex-packer/core`): packers, trimming, filters, sheet splitters, exporters and their Mustache templates, pack options and the `.ftpp` project format. Strict TypeScript without DOM or Node APIs: images are opaque values with a size, and pixel access and drawing go through small hooks, so the same code can later run in a worker or a CLI.
- `src/client`: the React UI and the platform glue (canvas, file loading, ZIP download).

Every exporter template has a snapshot test (`packages/core/src/exporters/__snapshots__`). When you change a template on purpose, update the snapshots with `npx vitest run -u` and review the diff.

### TypeScript

`tsconfig.json` is strict. JavaScript files are still allowed (`allowJs`) but not type-checked; new modules are written in TypeScript and existing ones move over file by file. Some Biome rules are reported as warnings until the code they flag has been reworked; `biome.jsonc` notes which phase removes each one.

## Deployment

Pushes to `main` run `.github/workflows/deploy-pages.yml`. The workflow installs from `package-lock.json`, builds the web app, and deploys `dist/web` with GitHub's Pages actions. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions** once before the first deployment.

## Desktop app (deprecated)

The Electron application under `electron/` and `src/client/platform/electron/` is frozen on its original Electron 4 toolchain and is no longer built or released. It is planned to be replaced by a Tauri app; until then the web app / PWA is the maintained version.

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

| prop         | type    | description                        |
| ------------ | ------- | ---------------------------------- |
| imageWidth   | Number  | texture width                      |
| imageHeight  | Number  | texture height                     |
| scale        | Number  | texture scale                      |
| format       | String  | texture format                     |
| imageName    | String  | texture name                       |
| imageFile    | String  | texture file (name with extension) |
| base64Export | Boolean | base64 export flag                 |
| base64Prefix | String  | prefix for base64 string           |
| imageData    | String  | base64 image data                  |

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
