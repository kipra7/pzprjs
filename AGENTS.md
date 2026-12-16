# realtime 向け開発ルール

この fork（kipra7/pzprjs）は、[realtimepuz](https://github.com/kipra7/realtimepuz) のエディタを robx/pzprjs から作るためにある。リアルタイムソルバー用の変更は realtime ブランチだけに置く。

## ブランチ

- main は robx/pzprjs の main との同期専用。fast-forward のみで、独自のコミットや PR を入れない。
- 独自の変更は realtime から作業ブランチを切り、PR の宛先を kipra7/pzprjs の realtime にする。
- robx を取り込むときは、fork の main を fast-forward し、それを realtime 起点の作業ブランチにマージする。分岐や競合があれば上書きせずに差分を調べ、下の検証を通してから realtime に入れる。共有履歴は書き換えない。

## 変更の置き場所

robx との衝突を避けるため、独自の変更は新しいファイルに置く。robx のファイルへの変更は `src/pzpr.js` のファイル一覧に2行足すことだけにとどめる。

| ファイル | 内容 |
| --- | --- |
| `src/puzzle/BoardChange.js` | 盤面の変更が確定した後に1回だけ出す `boardchange` イベント |
| `src/puzzle/SolverOverlay.js` | cspuz_core の Board JSON を盤面とは別に保持し、専用の描画層に重ねる |
| `test/puzzle/board_change_test.js`・`solver_overlay_test.js` | 上の2つの試験 |
| `docs/Realtime.md` | API、対応する項目、既知の制限 |

- 種目ファイル（`src/variety/*.js`）や共通の描画関数は書き換えない。ソルバーの結果は種目の `paint()` の後に、種目に依存しない形で描く。
- robx のメソッドは、元の関数を保持して呼び出す形で包む。本体をコピーして書き換えない。
- どうしても robx のファイルを変える必要がある場合は、1つのコミットに分け、理由と元に戻す条件を `docs/Realtime.md` に記録する。

## 検証

```sh
npm ci
npm run check-format
npm run build
npm run lint
npm test
```

realtime ブランチを更新したら、realtimepuz 側で汎用 Wasm を使ったブラウザ試験を通してから、そのコミットを固定する。PR には取り込んだ robx の範囲、衝突の解消内容、実行した試験、未検証の条件を書く。生成物（`dist/`）はコミットしない。
