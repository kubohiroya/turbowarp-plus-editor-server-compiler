# TurboWarp Plus Editor Server Compiler

[日本語](README.ja.md)

A panel that converts the scripts of the project open in TurboWarp Plus Editor that answer HTTP requests into a program for Cloudflare Workers. The compiler of [turbowarp-http-server](https://github.com/kubohiroya/turbowarp-http-server) does the conversion. Design: [turbowarp-plus-editor#1373](https://github.com/kubohiroya/turbowarp-plus-editor/issues/1373) (in Japanese).

## Use

1. Type a name for the application and press “Convert”.
2. Blocks that cannot be converted are listed with the reason and their sprite. “Show the block” goes to the block.
3. After a conversion, look at the generated files and press “Save as ZIP”.
4. Unpack the ZIP and run the command shown in a terminal to publish it on Cloudflare.

- The conversion stays in the browser. The project is not sent or published, and the panel handles no Cloudflare keys.
- When the project changes after a conversion, the panel asks to convert again.
- The compiler is loaded on the first conversion.

## Embedding

```ts
import {mountServerCompiler, serverCompilerIcon, serverCompilerTitle} from '@kubohiroya/turbowarp-plus-editor-server-compiler';
import '@kubohiroya/turbowarp-plus-editor-server-compiler/styles.css';

const panel = mountServerCompiler(element, {
  vm,
  locale: 'en',
  title: 'Title of the project', // suggests the name of the application
  showBlock: ({targetId, blockId}) => { /* show the block in the code area */ }
});
panel.dispose();
```

- `vm` needs `toJSON()` and a `runtime` with `targets`, `on()` and `removeListener()`. The package does not use the GUI, React or Blockly.
- The colors of the text and the background are those of the surroundings.
- Web Crypto needs a page on HTTPS or `localhost`.

## Development

```sh
npm ci --ignore-scripts
npm run typecheck && npm test
npx playwright install chromium && npm run test:browser
```

The version of `turbowarp-http-server` is pinned. When raising it, check the converted output and what the panel shows.

To release, raise the version in `package.json`, merge it into main and add the tag `v<version>`. GitHub Actions runs the checks and publishes to npm.

The license is MPL-2.0.
