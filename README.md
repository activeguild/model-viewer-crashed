# model-viewer crash × visibilitychange

`<model-viewer>` がクラッシュ（WebGL コンテキストロスト／タブのプロセスクラッシュ）したときに、
`visibilitychange` などのページライフサイクルイベントが発火するかを確認する検証用 Web アプリです。

## できること

- model-viewer の表示・追加（1 個 / 10 個）
- AR 起動: `activateAR()` の呼び出し（`ar-modes` / `ios-src` を画面で変更可）、AR 起動後に GPU 圧迫を連続実行するボタン
  - `ar-status` の遷移（前→後、activateAR からの経過時間、その時の visibility / hasFocus）を AR 欄に表示し、ログ・サマリにも記録
  - `ar-tracking` / `quick-look-button-tapped` / `hashchange` を記録、blur・focus・visibilitychange にも activateAR からの経過時間を付与
- クラッシュ操作
  - `WEBGL_lose_context` による WebGL コンテキストの強制ロスト／復元
  - GPU メモリ圧迫（4096² RGBA テクスチャを 512MB ずつ確保、連続実行可）
  - JS ヒープ圧迫（256MB ずつ確保、連続実行可）
- イベント記録: `visibilitychange`（visible→hidden / hidden→visible と hidden だった時間）、`focus`・`blur`（blur / visible からの経過時間） / `pagehide` / `pageshow` / `beforeunload` / `freeze` / `resume` /
  `webglcontextlost` / `webglcontextrestored` / model-viewer の `load`・`error` / `window.onerror`
- ログは各イベント発生時に **同期的に localStorage へ保存** するため、タブがクラッシュして再読み込みされても残ります。
- セッション別サマリで「pagehide なしで終わった（＝異常終了の疑い）セッション」と、その中で
  `visibilitychange → hidden` が発火していたかを確認できます。

## 使い方

1. ページを開き、モデルが表示されるのを待つ
2. 「クラッシュ操作」のボタンでクラッシュさせる
3. タブが落ちて再読み込みされたら、サマリの前回セッション行とログを確認する
   （iOS Safari では「問題が繰り返し起きました」表示のあと再読み込みされます）

## ローカル実行

```bash
npm run dev
```

## Vercel へのデプロイ

ビルド不要の静的サイトです（`public/` を配信、設定は `vercel.json`）。

- Vercel ダッシュボードで「Add New → Project」からこのリポジトリを Import → そのまま Deploy
- または CLI: `npx vercel --prod`
