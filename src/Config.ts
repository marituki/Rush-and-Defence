// ============================================================
// Config.ts : 調整用の設定値
// ルールの数字を変えたいときは、まずこのファイルを見てください。
// 試合時間（40分 = 通常30分 + サドンデス10分）はここではなく、Portal のブラウザ側で設定します。
// ============================================================

// ---- 開始時のチームシャッフル ----

/** false にするとシャッフルせず、すぐに出撃できます。 */
const SHUFFLE_ENABLED = true;

/**
 * 参加者の読み込みを待つ秒数。この間は出撃できません。
 * 試合時間の時計は、この間も進みます。
 */
const SHUFFLE_WAIT_SECONDS = 15;

// ---- M-COM ----
// M-COM はマップから自動で数えるため、個数や ObjId をここに書く必要はありません。

/**
 * 起爆してから爆発するまでの秒数。0 ならゲーム標準の時間です（CUSTOM_MCOM が true なら60秒）。
 * 例：30 にすると、起爆の30秒後に爆発します。
 */
const MCOM_FUSE_SECONDS: number = 180;

/**
 * true：長押しで設置・解除する自作の仕組みを使います（McomHold.ts）。
 * false：ゲーム標準の起爆操作を使います。下の MCOM_ARM_SECONDS などは無効になります。
 */
const CUSTOM_MCOM: boolean = true;

/** 設置に必要な、長押しの秒数。 */
const MCOM_ARM_SECONDS: number = 3;

/** 解除に必要な、長押しの秒数。 */
const MCOM_DEFUSE_SECONDS: number = 3;

/**
 * true：ボタンを離すと中断します。
 * false：1回押せば、近くにいるだけで進みます。長押ししても中断してしまう場合は false にしてください。
 */
const MCOM_REQUIRE_HOLD: boolean = true;

/** 設置・解除を続けられる、M-COM からの距離（m）。 */
const MCOM_HOLD_RADIUS = 3;

/** ボタンの表示が出る位置の高さ（m）。M-COM の足元が基準です。 */
const MCOM_INTERACT_HEIGHT = 1;

/** BOT も、M-COM の近くにいれば設置・解除するか。 */
const MCOM_BOTS_CAN_ARM: boolean = true;

/**
 * 画面上部に、公式の M-COM の HUD を出すか。
 * 自作の A・B・C… の並びと重なるため、通常は false。
 * CUSTOM_MCOM が false のときは自作の並びがないので、この設定に関係なく表示します。
 */
const MCOM_SHOW_OFFICIAL_HUD: boolean = false;

/**
 * 画面上部の A・B・C… と音声の拠点名を、ObjId の大きい順に付けるか。false なら小さい順です。
 * 地図の記号は、Godot の Sector の MCOMs に登録した順に付きます。
 * 地図と逆になっていたら、ここを切り替えてください。
 */
const MCOM_LETTERS_REVERSED: boolean = false;

/** M-COM からこの距離（m）以内のプレイヤーを「起爆した人」の候補にします。 */
const MCOM_ARM_RADIUS = 5;

/**
 * 起爆された M-COM の所有者を、起爆した側の「敵チーム」に変更するか。
 * 通常は false。実機テストで「敵が解除できない」場合だけ true を試してください。
 */
const CHANGE_OWNER_WHEN_ARMED = false;

// ---- サドンデス ----

/**
 * サドンデス開始時に未出撃だった人が、出撃できる制限時間（秒）。
 * 放置している人がいると試合が終わらなくなるため設けています。0 で無制限。
 */
const SUDDEN_DEATH_DEPLOY_LIMIT = 60;

/** 全滅を確定するまでの猶予（秒）。この間に相打ちになれば引き分けです。 */
const WIPEOUT_CONFIRM_SECONDS = 1;

// ---- 試合終了 ----

/** 結果を表示してから、試合を終了するまでの秒数。 */
const RESULT_SECONDS = 5;
