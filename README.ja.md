# TurboWarp Plus Editor Server Compiler

[English](README.md)

TurboWarp Plus Editor で開いている作品のうち、HTTP の要求に答えるスクリプトを、Cloudflare Workers で動くプログラムに変換するパネル。変換は [turbowarp-http-server](https://github.com/kubohiroya/turbowarp-http-server) のコンパイラが行う。設計は [turbowarp-plus-editor#1373](https://github.com/kubohiroya/turbowarp-plus-editor/issues/1373)。

## できること

1. アプリの名前を入れて「変換する」を押す。
2. 変換できないブロックがあれば、理由とスプライトを一覧で示す。「ブロックを表示」を押すと、そのブロックへ移動する。
3. 変換できたら、できたファイルを確かめて「ZIP で保存」を押す。
4. ZIP を展開し、表示されたコマンドをターミナルで実行すると、Cloudflare に公開できる。

- 変換はブラウザーの中だけで行う。作品をどこにも送らず、公開もしない。Cloudflare の鍵は扱わない。
- 変換したあとで作品を変えると、もう一度変換するよう知らせる。
- コンパイラは、最初に変換するときに読み込む。

## 組み込み

```ts
import {mountServerCompiler, serverCompilerIcon, serverCompilerTitle} from '@kubohiroya/turbowarp-plus-editor-server-compiler';
import '@kubohiroya/turbowarp-plus-editor-server-compiler/styles.css';

const panel = mountServerCompiler(element, {
  vm,
  locale: 'ja',
  title: '作品の題名', // アプリの名前の候補に使う
  showBlock: ({targetId, blockId}) => { /* コードエリアでそのブロックを見せる */ }
});
panel.dispose();
```

- `vm` は、`toJSON()` と、`targets`・`on()`・`removeListener()` を持つ `runtime` があればよい。GUI、React、Blockly は使わない。
- 文字と背景の色は、置いた場所のものを引き継ぐ。
- Web Crypto を使うため、HTTPS か `localhost` のページで動かす。

## 開発

```sh
npm ci --ignore-scripts
npm run typecheck && npm test
npx playwright install chromium && npm run test:browser
```

`turbowarp-http-server` の `/compiler` を含む版は、まだ npm にない。それまでは GitHub のコミットを固定して使い、誤って公開しないように `private` にしている。その版が公開されたら、依存を npm の版に替え、`private` を外してから、このパッケージを公開する。

ライセンスは MPL-2.0。
