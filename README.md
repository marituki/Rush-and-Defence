# Rush and Defence

マップに奇数個ある M-COM を2チームで奪い合い、**過半数を先に破壊したチームが勝つ**、BF6 Portal 用の非公式ゲームモードです。ルールは機能ごとのファイルに分けてあり、Portal 用の `script.ts` と `strings.json` にまとめて使います。

**[更新履歴](CHANGELOG.md)** · [English guide](#english-guide)

> [!NOTE]
> 開発中です。おかしな動作を見つけたら、Issues で教えてください。

## Portal に取り込む2ファイル

**`script.ts` と `strings.json` は、必ずセットで使ってください。** 遊ぶだけなら、ビルドは不要です。

| ファイル | Portal での取り込み先 |
|---|---|
| [dist/default/script.ts](dist/default/script.ts) | スクリプト欄 |
| [dist/default/strings.json](dist/default/strings.json) | テキスト文字列欄 |

> [!IMPORTANT]
> **Portal の試合時間は 40分 にしてください。** 最初の30分が通常の試合、残りの10分がサドンデスです。

## ルール

- M-COM は全て中立で始まり、どちらのチームも設置できます。
- 設置と解除は、ボタンの長押し（3秒）です。離す・離れる・倒れると最初からやり直しです。
- 設置から180秒で爆発し、設置したチームの得点になります。相手チームは爆発前に解除できます。
- 30分で決着しなければ、破壊数の多いチームの勝ちです。同数ならサドンデスに入ります。
- 試合開始時に、人間のプレイヤーを2チームへシャッフルします。
- スコアボードには、名前・キル・デス・アシスト・設置数が出ます。

### サドンデス

- 再出撃はできません。開始時に未出撃だった人だけ、1回出撃できます。
- 残った M-COM を先に破壊するか、相手を全滅させると勝ちです。
- 両チームが全滅するか、10分で決着しなければ引き分けです。

## マップの準備

マップのデータは含まれていません。Portal SDK の Godot で、次のものを置いてください。

| 置くもの | 設定 |
|---|---|
| `MCOM` を奇数個 | `ObjId` は全て別の番号。`StartingOwnerTeamID` は `TeamNeutral` |
| `Sector` を1個 | `SectorArea` に範囲、`MCOMs` に全ての M-COM を `ObjId` の大きい順で登録 |
| `HQ_PlayerSpawner` を2個 | チーム1用とチーム2用 |

## 改造する

数字や文章を少し変えるだけなら、`dist/default` の2ファイルを直接書き換えて使えます。

大きく変える場合は、`src` の分割したファイルを編集し、1つの `script.ts` にまとめてください。
まとめるツールは、このリポジトリには含まれていません。このゲームは [TOKAI Portal Builder](https://github.com/LabWLM/TOKAI-Portal-Builder)（LabWLM）でまとめています。使い方は、リンク先を見てください。

> [!IMPORTANT]
> **ファイルは、次の順番で結合してください。**
>
> `Config.ts` → `State.ts` → `Hud.ts` → `Shuffle.ts` → `Mcom.ts` → `Scoreboard.ts` → `McomHold.ts` → `SuddenDeath.ts` → `Match.ts` → `Main.ts`

| 目的 | 場所・操作 |
|---|---|
| 秒数などの数字 | [src/Config.ts](src/Config.ts) |
| 画面に出る文章 | [src/strings.json](src/strings.json) |
| 画面の位置・大きさ・色 | [src/Hud.ts](src/Hud.ts) |
| 長押しの設置・解除・爆発 | [src/McomHold.ts](src/McomHold.ts) |
| 破壊数と、破壊したチームの判定 | [src/Mcom.ts](src/Mcom.ts) |
| 試合の流れと勝敗 | [src/Match.ts](src/Match.ts) |
| スコアボードと個人の成績 | [src/Scoreboard.ts](src/Scoreboard.ts) |
| サドンデス中の生存者 | [src/SuddenDeath.ts](src/SuddenDeath.ts) |
| チームシャッフル | [src/Shuffle.ts](src/Shuffle.ts) |
| ゲームからの通知の受付 | [src/Main.ts](src/Main.ts) |

### よく使う設定

| 設定 | 内容 | 初期値 |
|---|---|---|
| `MCOM_FUSE_SECONDS` | 設置から爆発までの秒数 | 180 |
| `MCOM_ARM_SECONDS` | 設置に必要な長押しの秒数 | 3 |
| `MCOM_DEFUSE_SECONDS` | 解除に必要な長押しの秒数 | 3 |
| `MCOM_REQUIRE_HOLD` | `false` にすると、1回押して近くにいれば進む | `true` |
| `MCOM_LETTERS_REVERSED` | 画面上部の A・B・C… が地図と逆のときに切り替える（`true` は `ObjId` の大きい順） | `true` |
| `SHUFFLE_ENABLED` | 開始時のチームシャッフル | `true` |

## 既知の制約

- 両チームが BOT を含めて満員の場合、シャッフルでの移動に失敗することがあります。
- BOT はボタンを押さず、M-COM の近くに一定時間いると設置・解除します。

## English guide

Rush and Defence is an unofficial BF6 Portal game mode. Two teams fight over an odd number of neutral M-COMs, and the first team to destroy the majority wins.

1. Import [script.ts](dist/default/script.ts) and [strings.json](dist/default/strings.json) into the matching Portal fields. Always use them as a pair.
2. Set the match time to **40 minutes**: 30 minutes of regular play plus up to 10 minutes of sudden death.
3. Prepare your own map with an odd number of `MCOM` objects (unique `ObjId`, `TeamNeutral`), one `Sector` listing all of them in descending `ObjId` order, and two `HQ_PlayerSpawner` objects. No map data is included.

Hold the interact button for 3 seconds to arm or defuse. An armed M-COM explodes after 180 seconds. If the destroyed counts are tied after 30 minutes, sudden death begins with no respawns.

To modify the mode, edit the files in `src` and combine them into one script in the order listed above. No build tool is included; this project uses [TOKAI Portal Builder](https://github.com/LabWLM/TOKAI-Portal-Builder). In-game text is in Japanese and can be edited in [src/strings.json](src/strings.json).

## クレジット

- [TOKAI Portal Builder](https://github.com/LabWLM/TOKAI-Portal-Builder)（LabWLM）：分割したファイルをまとめるために使いました（同梱していません）。
- [TOKAI Conquest V6](https://github.com/LabWLM/LabWLM-TOKAI_Conquest_V6)（LabWLM）：チームシャッフルの流れ、時間切れの検出方法、画面の配色を参考にしました。コードは新しく書いています。

個人が作った非公式の作品で、Electronic Arts とは関係ありません。

## License

[MIT License](LICENSE) © 2026 marituki.
