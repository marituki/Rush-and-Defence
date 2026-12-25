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
;
// ============================================================
// State.ts : 試合の進行状態と、全ファイルで使う小さな共通関数
// ============================================================

/**
 * 試合の進行状態。必ず次の順に進みます。
 *   waiting     … 開始前
 *   opening     … シャッフル中（出撃不可）
 *   playing     … 通常の試合（M-COM の奪い合い）
 *   suddenDeath … サドンデス（残った M-COM の取り合い・再出撃なし）
 *   ended       … 決着済み
 */
type Phase = "waiting" | "opening" | "playing" | "suddenDeath" | "ended";

/** チーム番号。0 は「中立・不明・引き分け」を表します。 */
type TeamNumber = 0 | 1 | 2;

let phase: Phase = "waiting";

/** 試合ごとに増える番号。待ち時間の後に「まだ同じ試合か」を確かめるために使います。 */
let matchNumber = 0;

function setPhase(next: Phase): void {
  phase = next;
  log("phase -> " + next);
}

function beginNewMatch(): void {
  matchNumber += 1;
  setPhase("opening");
}

/** M-COM を起爆・解除・破壊できる状態か（通常の試合中とサドンデス中）。 */
function isMcomPhase(): boolean {
  return phase === "playing" || phase === "suddenDeath";
}

/** PortalLog.txt に出力します。[MCOM] で検索すると、このゲームのログだけ見られます。 */
function log(text: string): void {
  console.log("[MCOM] " + text);
}

/** 失敗しても試合を止めたくない処理（音や表示など）を実行します。 */
function attempt(label: string, action: () => void): void {
  try {
    action();
  } catch (error) {
    log("ERROR in " + label + ": " + error);
  }
}

// ---- プレイヤーに関する共通関数（人間・BOT 共通） ----

function getAllPlayers(): mod.Player[] {
  const list = mod.GetAllPlayers();
  const players: mod.Player[] = [];
  for (let i = 0; i < mod.CountOf(list); i++) {
    const player = mod.ValueInArray(list, i) as mod.Player;
    if (mod.IsPlayerValid(player)) players.push(player);
  }
  return players;
}

function getTeamNumber(player: mod.Player): TeamNumber {
  const team = mod.GetTeam(player);
  if (mod.Equals(team, mod.GetTeam(1))) return 1;
  if (mod.Equals(team, mod.GetTeam(2))) return 2;
  return 0;
}

function getEnemyTeamNumber(team: TeamNumber): TeamNumber {
  if (team === 0) return 0;
  return team === 1 ? 2 : 1;
}

function isBot(player: mod.Player): boolean {
  return mod.GetSoldierState(player, mod.SoldierStateBool.IsAISoldier);
}

/** 戦場に立っているか。ダウン中（蘇生待ち）は含みません。 */
function isStandingOnField(player: mod.Player): boolean {
  return (
    mod.GetSoldierState(player, mod.SoldierStateBool.IsAlive) &&
    !mod.GetSoldierState(player, mod.SoldierStateBool.IsManDown)
  );
}
;
// ============================================================
// Hud.ts : 画面表示
// 表示する文章そのものは strings.json にあります。
//
// 画面上部の並び（見る人から見て、味方が左・敵が右）
//   ┌────────┬────────┬────────┐
//   │  味方  │  中央  │   敵   │  … 数字
//   │ 破壊数 │        │ 破壊数 │  … 見出し
//   └━━青━━┴────────┴━━赤━━┘
//   中央は、通常時が「勝利に必要な数」、サドンデス中が「残り時間」です。
//
//   その下に A・B・C… の並び（自作の M-COM のときだけ）
//     白い文字 = 中立、色つきの板 = 設置済み（下に爆発までの時間）、
//     色つきの文字 = 破壊済み。色は、設置・破壊したのが味方なら青、敵なら赤です。
//
//   設置・解除の間は、画面中央の下に進み具合の棒を出します。
// 配色と半透明の黒い板は、TOKAI Conquest V6 の画面を参考にしています。
// ============================================================

type HudPart = "friendly" | "center" | "enemy";

const HUD_INFO_NAME = "mcom_info";

// ---- 位置と大きさ（画面の上端・中央が基準） ----
const HUD_TOP = 80;
const HUD_PANEL_WIDTH = 120;
const HUD_PANEL_GAP = 4;
const HUD_VALUE_HEIGHT = 36;
const HUD_LABEL_HEIGHT = 20;
const HUD_BAR_HEIGHT = 3;
const HUD_STRIP_TOP = 146;
const HUD_INFO_TOP = 206;
const HUD_PANEL_ALPHA = 0.68;

const STRIP_BOX_SIZE = 34;
const STRIP_GAP = 14;
/** 文字を用意してある数（A～I）。これより多い M-COM は並びに出しません。 */
const STRIP_MAX = 9;

const PROGRESS_WIDTH = 260;
const PROGRESS_HEIGHT = 10;
/** 画面の中心から下へずらす量。 */
const PROGRESS_OFFSET_Y = 170;

/** 残り時間を赤くする秒数。 */
const HUD_LOW_TIME_SECONDS = 60;

/** 最後に表示した残り秒数。同じ秒の間は書き換えません。 */
let shownSuddenDeathSecond = -1;
/** 並びに最後に表示した内容。同じ内容なら書き換えません。 */
let shownStrip: string[] = [];
/** チームごとの、音声アナウンスの部品。 */
let announcers = new Map<TeamNumber, mod.VO>();

function getHudColor(kind: HudPart | "black" | "label"): mod.Vector {
  if (kind === "friendly") return mod.CreateVector(77 / 255, 141 / 255, 1);
  if (kind === "enemy") return mod.CreateVector(1, 77 / 255, 77 / 255);
  if (kind === "label") return mod.CreateVector(167 / 255, 178 / 255, 193 / 255);
  if (kind === "black") return mod.CreateVector(0, 0, 0);
  return mod.CreateVector(1, 1, 1);
}

function getHudName(team: TeamNumber, part: HudPart, item: "value" | "label" | "bar"): string {
  return "mcom_hud_" + team + "_" + part + "_" + item;
}

/** 画面上部の部品を作ります。試合開始時に1回だけ呼びます。 */
function createHud(): void {
  mod.DeleteAllUIWidgets();
  shownSuddenDeathSecond = -1;
  shownStrip = [];

  // 味方と敵の位置が逆になるため、チームごとに別の部品を作ります。
  for (const team of [1, 2] as TeamNumber[]) {
    const offset = HUD_PANEL_WIDTH + HUD_PANEL_GAP;
    addHudPanel(team, "friendly", -offset);
    addHudPanel(team, "center", 0);
    addHudPanel(team, "enemy", offset);
  }
  // 全員共通のお知らせ欄（シャッフル待ちや結果発表）
  mod.AddUIText(HUD_INFO_NAME, mod.CreateVector(0, HUD_INFO_TOP, 0), mod.CreateVector(760, 38, 0),
    mod.UIAnchor.TopCenter, mod.GetUIRoot(), true, 0, getHudColor("black"), HUD_PANEL_ALPHA, mod.UIBgFill.Solid,
    mod.Message(mod.stringkeys.hud_loading), 22, getHudColor("center"), 1, mod.UIAnchor.Center,
    mod.UIDepth.AboveGameUI);
  setHudInfoVisible(false);
}

/** 数字・見出し・色の線を縦に並べた板を1枚作ります。 */
function addHudPanel(team: TeamNumber, part: HudPart, x: number): void {
  const labelTop = HUD_TOP + HUD_VALUE_HEIGHT;
  addHudText(getHudName(team, part, "value"), x, HUD_TOP, HUD_VALUE_HEIGHT, 28, getHudColor(part), team);
  addHudText(getHudName(team, part, "label"), x, labelTop, HUD_LABEL_HEIGHT, 12, getHudColor("label"), team);
  mod.AddUIContainer(getHudName(team, part, "bar"), mod.CreateVector(x, labelTop + HUD_LABEL_HEIGHT, 0),
    mod.CreateVector(HUD_PANEL_WIDTH, HUD_BAR_HEIGHT, 0), mod.UIAnchor.TopCenter, mod.GetUIRoot(), true, 0,
    getHudColor(part), 1, mod.UIBgFill.Solid, mod.UIDepth.AboveGameUI, mod.GetTeam(team));
}

function addHudText(
  name: string, x: number, y: number, height: number, textSize: number, color: mod.Vector, team: TeamNumber
): void {
  mod.AddUIText(name, mod.CreateVector(x, y, 0), mod.CreateVector(HUD_PANEL_WIDTH, height, 0),
    mod.UIAnchor.TopCenter, mod.GetUIRoot(), true, 0, getHudColor("black"), HUD_PANEL_ALPHA, mod.UIBgFill.Solid,
    mod.Message(mod.stringkeys.hud_loading), textSize, color, 1, mod.UIAnchor.Center,
    mod.UIDepth.AboveGameUI, mod.GetTeam(team));
}

function findHudWidget(name: string): mod.UIWidget {
  return mod.FindUIWidgetWithName(name) as mod.UIWidget;
}

function setHudText(name: string, message: mod.Message): void {
  mod.SetUITextLabel(findHudWidget(name), message);
}

/** 板1枚の数字と見出しを書き換えます。 */
function setHudPanel(team: TeamNumber, part: HudPart, value: mod.Message, label: mod.Message): void {
  setHudText(getHudName(team, part, "value"), value);
  setHudText(getHudName(team, part, "label"), label);
}

function setHudInfoVisible(visible: boolean): void {
  mod.SetUIWidgetVisible(findHudWidget(HUD_INFO_NAME), visible);
}

/** お知らせ欄に文章を出します。 */
function showHudInfo(message: mod.Message): void {
  setHudText(HUD_INFO_NAME, message);
  setHudInfoVisible(true);
}

/** 両チームの破壊数。中央は、通常時だけ「勝利に必要な数」にします。 */
function showMcomScore(team1: number, team2: number, needed: number): void {
  const counts = [0, team1, team2];
  for (const team of [1, 2] as TeamNumber[]) {
    setHudPanel(team, "friendly", mod.Message(mod.stringkeys.hud_number, counts[team]),
      mod.Message(mod.stringkeys.hud_friendly_destroyed));
    setHudPanel(team, "enemy", mod.Message(mod.stringkeys.hud_number, counts[getEnemyTeamNumber(team)]),
      mod.Message(mod.stringkeys.hud_enemy_destroyed));
    if (phase === "suddenDeath") continue;
    setHudPanel(team, "center", mod.Message(mod.stringkeys.hud_needed, needed),
      mod.Message(mod.stringkeys.hud_needed_label));
  }
}

/** サドンデス中：左右の板を残り人数に切り替えます。 */
function showSurvivors(team1: number, team2: number): void {
  const counts = [0, team1, team2];
  for (const team of [1, 2] as TeamNumber[]) {
    setHudPanel(team, "friendly", mod.Message(mod.stringkeys.hud_number, counts[team]),
      mod.Message(mod.stringkeys.hud_friendly_alive));
    setHudPanel(team, "enemy", mod.Message(mod.stringkeys.hud_number, counts[getEnemyTeamNumber(team)]),
      mod.Message(mod.stringkeys.hud_enemy_alive));
  }
}

/** 秒数を「分:秒」の文章にします。 */
function getTimeMessage(total: number): mod.Message {
  const seconds = total % 60;
  return mod.Message(mod.stringkeys.hud_time,
    Math.floor(total / 60), Math.floor(seconds / 10), seconds % 10);
}

/** サドンデス中：中央の板に残り時間を「分:秒」で出します。 */
function showSuddenDeathTime(remaining: number): void {
  const total = Math.max(0, Math.floor(remaining));
  if (total === shownSuddenDeathSecond) return;
  shownSuddenDeathSecond = total;

  const time = getTimeMessage(total);
  for (const team of [1, 2] as TeamNumber[]) {
    setHudPanel(team, "center", time, mod.Message(mod.stringkeys.hud_sudden_death));
    if (total <= HUD_LOW_TIME_SECONDS) {
      mod.SetUITextColor(findHudWidget(getHudName(team, "center", "value")), getHudColor("enemy"));
    }
  }
}

// ---- A・B・C… の並び ----

function getStripName(team: TeamNumber, index: number, item: "letter" | "time"): string {
  return "mcom_strip_" + team + "_" + index + "_" + item;
}

function createMcomStrip(count: number): void {
  const shown = Math.min(count, STRIP_MAX);
  const step = STRIP_BOX_SIZE + STRIP_GAP;
  const black = getHudColor("black");
  const white = getHudColor("center");
  for (const team of [1, 2] as TeamNumber[]) {
    for (let index = 0; index < shown; index++) {
      const x = (index - (shown - 1) / 2) * step;
      mod.AddUIText(getStripName(team, index, "letter"), mod.CreateVector(x, HUD_STRIP_TOP, 0),
        mod.CreateVector(STRIP_BOX_SIZE, STRIP_BOX_SIZE, 0), mod.UIAnchor.TopCenter, mod.GetUIRoot(), true, 0,
        black, HUD_PANEL_ALPHA, mod.UIBgFill.Solid, mod.Message(mod.stringkeys["hud_letter_" + (index + 1)]),
        22, white, 1, mod.UIAnchor.Center, mod.UIDepth.AboveGameUI, mod.GetTeam(team));
      mod.AddUIText(getStripName(team, index, "time"), mod.CreateVector(x, HUD_STRIP_TOP + STRIP_BOX_SIZE, 0),
        mod.CreateVector(STRIP_BOX_SIZE + STRIP_GAP, 18, 0), mod.UIAnchor.TopCenter, mod.GetUIRoot(), false, 0,
        black, HUD_PANEL_ALPHA, mod.UIBgFill.Solid, getTimeMessage(0),
        14, white, 1, mod.UIAnchor.Center, mod.UIDepth.AboveGameUI, mod.GetTeam(team));
    }
  }
}

/** M-COM 1つ分の表示を更新します。actor は設置・破壊したチームです。 */
function updateMcomStrip(index: number, actor: TeamNumber, destroyed: boolean, fuseSeconds: number): void {
  if (index >= STRIP_MAX) return;
  const state = actor + "/" + destroyed + "/" + fuseSeconds;
  if (shownStrip[index] === state) return;
  shownStrip[index] = state;

  const armed = actor !== 0 && !destroyed;
  for (const team of [1, 2] as TeamNumber[]) {
    const color = getHudColor(actor === 0 ? "center" : actor === team ? "friendly" : "enemy");
    const letter = findHudWidget(getStripName(team, index, "letter"));
    mod.SetUIWidgetBgColor(letter, armed ? color : getHudColor("black"));
    mod.SetUITextColor(letter, armed ? getHudColor("center") : color);
    mod.SetUITextAlpha(letter, destroyed ? 0.5 : 1);

    const time = findHudWidget(getStripName(team, index, "time"));
    mod.SetUIWidgetVisible(time, armed);
    if (armed) mod.SetUITextLabel(time, getTimeMessage(fuseSeconds));
  }
}

// ---- 設置・解除の進み具合（操作している本人だけに見えます） ----

function getProgressName(playerId: number, item: "label" | "back" | "fill"): string {
  return "mcom_hold_" + playerId + "_" + item;
}

function showHoldProgress(player: mod.Player, playerId: number, action: "arm" | "defuse"): void {
  const left = -PROGRESS_WIDTH / 2;
  const label = action === "arm" ? mod.stringkeys.hold_arm : mod.stringkeys.hold_defuse;
  const white = getHudColor("center");
  mod.AddUIText(getProgressName(playerId, "label"), mod.CreateVector(0, PROGRESS_OFFSET_Y - 24, 0),
    mod.CreateVector(PROGRESS_WIDTH, 28, 0), mod.UIAnchor.Center, mod.GetUIRoot(), true, 0,
    getHudColor("black"), 0, mod.UIBgFill.None, mod.Message(label), 20, white, 1, mod.UIAnchor.Center,
    mod.UIDepth.AboveGameUI, player);
  mod.AddUIContainer(getProgressName(playerId, "back"), mod.CreateVector(0, PROGRESS_OFFSET_Y, 0),
    mod.CreateVector(PROGRESS_WIDTH, PROGRESS_HEIGHT, 0), mod.UIAnchor.Center, mod.GetUIRoot(), true, 0,
    getHudColor("black"), HUD_PANEL_ALPHA, mod.UIBgFill.Solid, mod.UIDepth.AboveGameUI, player);
  mod.AddUIContainer(getProgressName(playerId, "fill"), mod.CreateVector(left, PROGRESS_OFFSET_Y, 0),
    mod.CreateVector(0, PROGRESS_HEIGHT, 0), mod.UIAnchor.Center, mod.GetUIRoot(), true, 0,
    white, 1, mod.UIBgFill.Solid, mod.UIDepth.AboveGameUI, player);
}

/** ratio は 0（開始）～ 1（完了）です。 */
function updateHoldProgress(playerId: number, ratio: number): void {
  const width = PROGRESS_WIDTH * Math.min(Math.max(ratio, 0), 1);
  const fill = findHudWidget(getProgressName(playerId, "fill"));
  // 部品は中心が基準なので、左端がそろうように位置も動かします。
  mod.SetUIWidgetSize(fill, mod.CreateVector(width, PROGRESS_HEIGHT, 0));
  mod.SetUIWidgetPosition(fill, mod.CreateVector((width - PROGRESS_WIDTH) / 2, PROGRESS_OFFSET_Y, 0));
}

function hideHoldProgress(playerId: number): void {
  for (const item of ["label", "back", "fill"] as const) {
    mod.DeleteUIWidget(findHudWidget(getProgressName(playerId, item)));
  }
}

// ---- 通知 ----

type McomEvent = "armed" | "defused" | "destroyed";

/** 公式の M-COM の HUD を出しているか。自作の並びと重なるときは隠します。 */
function isOfficialMcomHudShown(): boolean {
  return MCOM_SHOW_OFFICIAL_HUD || !CUSTOM_MCOM;
}

/**
 * M-COM の出来事を、公式の通知と音声で両チームへ知らせます。
 * index は A・B・C… の並びでの位置（0 = A）、actor は行動したチームです。
 */
function notifyMcom(mcom: mod.MCOM, index: number, event: McomEvent, actor: TeamNumber): void {
  if (actor === 0) return;
  for (const team of [1, 2] as TeamNumber[]) {
    const friendly = team === actor;
    const text = mod.Message(mod.stringkeys[event + (friendly ? "_friendly" : "_enemy")]);
    try {
      const data = mod.CreateGameEventNotificationData();
      // 公式の HUD を隠すと M-COM のアイコンが黒い四角になるため、別のアイコンを指定します。
      if (isOfficialMcomHudShown()) mod.SetObjectiveForGameEventNotificationData(data, mcom);
      else mod.SetIconForGameEventNotificationData(data, getMcomEventIcon(event));
      mod.SetMessageForGameEventNotificationData(data, text);
      mod.SetColorForGameEventNotificationData(data,
        friendly ? mod.GameEventNotificationColors.Friendly : mod.GameEventNotificationColors.Enemy);
      mod.SetSizeForGameEventNotificationData(data, mod.GameEventNotificationSizes.Large);
      mod.SendGameEventNotification(data, mod.GetTeam(team));
    } catch (error) {
      log("ERROR in notifyMcom: " + error);
      mod.DisplayNotificationMessage(text, mod.GetTeam(team));
    }
    attempt("announce", () => announceMcom(index, event, friendly, team));
  }
}

function getMcomEventIcon(event: McomEvent): mod.WorldIconImages {
  if (event === "armed") return mod.WorldIconImages.BombArmed;
  if (event === "defused") return mod.WorldIconImages.Diffuse;
  return mod.WorldIconImages.Explosion;
}

/** 音声で読み上げる拠点名（A～I）。画面上部の並びと同じ順です。 */
function getVoiceFlag(index: number): mod.VoiceOverFlags | undefined {
  const flags = mod.VoiceOverFlags;
  return [flags.Alpha, flags.Bravo, flags.Charlie, flags.Delta, flags.Echo,
    flags.Foxtrot, flags.Golf, flags.Hotel, flags.India][index];
}

function announceMcom(index: number, event: McomEvent, friendly: boolean, team: TeamNumber): void {
  const flag = getVoiceFlag(index);
  if (flag === undefined) return;
  let announcer = announcers.get(team);
  if (announcer === undefined) {
    const zero = mod.CreateVector(0, 0, 0);
    announcer = mod.SpawnObject(mod.RuntimeSpawn_Common.SFX_VOModule_OneShot2D, zero, zero) as mod.VO;
    announcers.set(team, announcer);
  }
  const voices = mod.VoiceOverEvents2D;
  const voice = {
    armed: friendly ? voices.MComArmFriendly : voices.MComArmEnemy,
    defused: friendly ? voices.MComDefuseFriendly : voices.MComDefuseEnemy,
    destroyed: friendly ? voices.MComDestroyedFriendly : voices.MComDestroyedEnemy
  }[event];
  mod.PlayVO(announcer, voice, flag, mod.GetTeam(team));
}

/** 味方と敵で違う文章を通知します。 */
function notifyTeams(actor: TeamNumber, forActor: mod.Message, forEnemy: mod.Message): void {
  if (actor === 0) return;
  mod.DisplayNotificationMessage(forActor, mod.GetTeam(actor));
  mod.DisplayNotificationMessage(forEnemy, mod.GetTeam(getEnemyTeamNumber(actor)));
}
;
// ============================================================
// Shuffle.ts : 試合開始時のチームシャッフル
//
// TOKAI Conquest V6 の「出撃を止めて参加者を待つ → 混ぜる → 出撃を解禁」という
// 流れを参考に、必要な部分だけを書き直したものです。
//   ・対象は人間だけ。BOT の人数合わせは Portal 側に任せます。
//   ・人間を無作為に並べ、交互に2チームへ分けます（人数差は最大1人）。
//
// 既知の制約（TOKAI 版と同じ）:
//   両チームが BOT 込みで満員だと、移動に失敗することがあります。
// ============================================================

/** 参加直後の人を動かさないため、この回数（≒秒）続けて確認できた人だけを対象にします。 */
const SHUFFLE_STABLE_COUNT = 3;

async function runTeamShuffle(): Promise<void> {
  const currentMatch = matchNumber;
  const seenCount = new Map<number, number>();

  // 1. 参加者が揃うのを待つ
  for (let left = SHUFFLE_WAIT_SECONDS; left > 0; left--) {
    showHudInfo(mod.Message(mod.stringkeys.shuffle_wait, left));
    for (const player of getAllPlayers()) {
      const id = mod.GetObjId(player);
      seenCount.set(id, (seenCount.get(id) ?? 0) + 1);
    }
    await mod.Wait(1);
    if (currentMatch !== matchNumber || phase !== "opening") return;
  }

  // 2. 対象者を選ぶ（人間・未出撃・所属チームあり）
  const members = getAllPlayers().filter(
    (player) =>
      (seenCount.get(mod.GetObjId(player)) ?? 0) >= SHUFFLE_STABLE_COUNT &&
      !isBot(player) &&
      !mod.GetSoldierState(player, mod.SoldierStateBool.IsAlive) &&
      getTeamNumber(player) !== 0
  );

  // 3. 混ぜて、交互にチームへ割り振る
  shuffleArray(members);
  const firstTeam: TeamNumber = Math.random() < 0.5 ? 1 : 2;
  const moves: { player: mod.Player; target: TeamNumber }[] = [];
  members.forEach((player, index) => {
    const target = index % 2 === 0 ? firstTeam : getEnemyTeamNumber(firstTeam);
    if (getTeamNumber(player) === target) return;
    mod.SetTeam(player, mod.GetTeam(target));
    moves.push({ player, target });
  });

  // 4. 移動できたかを確認してログに残す
  await mod.Wait(1);
  const failed = moves.filter(
    (move) => mod.IsPlayerValid(move.player) && getTeamNumber(move.player) !== move.target
  ).length;
  log("shuffle: members=" + members.length + " moves=" + moves.length + " failed=" + failed);
}

/** 配列の中身を無作為に並べ替えます（フィッシャー–イェーツ法）。 */
function shuffleArray<T>(items: T[]): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}
;
// ============================================================
// Mcom.ts : M-COM の管理（どちらのチームが何個破壊したか）
//
// 【このファイルで一番大事な点】
// SDK の OnMCOMDestroyed は「どの M-COM が壊れたか」しか教えてくれません。
// そこで、起爆された瞬間に近くで操作していた人を調べ、そのチームを armedBy に
// 記録しておき、爆発したときに「armedBy のチームが破壊した」と数えます。
// ============================================================

type McomRecord = {
  id: number;
  mcom: mod.MCOM;
  position: mod.Vector;
  destroyed: boolean;
  /** 現在起爆しているチーム。0 は起爆されていない、または不明。 */
  armedBy: TeamNumber;
  /** 最後にこの M-COM の近くで操作していたチームと時刻。 */
  lastTouch: { team: TeamNumber; time: number };
};

/** 起爆完了と同時に「操作中」が解除された場合に備え、直前の操作もこの秒数だけ有効にします。 */
const TOUCH_VALID_SECONDS = 1.5;
/** 操作中のプレイヤーを調べる間隔（秒）。短くするほど処理が重くなります。 */
const TOUCH_CHECK_INTERVAL = 0.1;

const mcomRecords: McomRecord[] = [];
/** チームごとの破壊数。[0] は判定できなかった数です。 */
const destroyedCount: [number, number, number] = [0, 0, 0];
/**
 * 操作の記録に使う時計（秒）。
 * 試合の時計が止まっていても判定できるように、自分で数えます。
 */
let touchClock = 0;

/** マップ上の M-COM を全て探し、中立（両チームが起爆可能）にします。 */
function setupMcoms(): void {
  mcomRecords.length = 0;
  destroyedCount.fill(0);
  touchClock = 0;

  const list = mod.GetAllMCOMs();
  for (let i = 0; i < mod.CountOf(list); i++) {
    const mcom = mod.ValueInArray(list, i) as mod.MCOM;
    mod.EnableGameModeObjective(mcom, true);
    // 自作の仕組みを使うときは「爆弾が必要」にして、標準の起爆操作を使えなくします。
    mod.SetMCOMArmType(mcom, CUSTOM_MCOM ? mod.MCOMArmType.Bomb : mod.MCOMArmType.Default);
    // M-COM 自体は有効のまま、公式の HUD の表示だけを切り替えます。
    mod.SetObjectiveUIEnabled(mcom, isOfficialMcomHudShown());
    mod.SetMCOMOwner(mcom, mod.GetTeam(0));
    if (MCOM_FUSE_SECONDS > 0) mod.SetMCOMFuseTime(mcom, MCOM_FUSE_SECONDS);
    mcomRecords.push({
      id: mod.GetObjId(mcom),
      mcom,
      position: mod.GetObjectPosition(mcom),
      destroyed: false,
      armedBy: 0,
      lastTouch: { team: 0, time: -999 }
    });
  }
  // この並び順が、そのまま画面上部の A・B・C… と、音声の拠点名になります。
  mcomRecords.sort((a, b) => (MCOM_LETTERS_REVERSED ? b.id - a.id : a.id - b.id));
  checkMcomPlacement();
}

/** 配置ミスを見つけたら、ログと画面の両方で知らせます。 */
function checkMcomPlacement(): void {
  const total = mcomRecords.length;
  const uniqueIds = new Set(mcomRecords.map((record) => record.id)).size;
  log("mcom total=" + total + " needed=" + getMajority());
  if (total % 2 === 0) {
    log("ERROR: place an odd number of MCOMs");
    mod.DisplayNotificationMessage(mod.Message(mod.stringkeys.error_mcom_count, total));
  }
  if (uniqueIds !== total) {
    log("ERROR: MCOM ObjId is duplicated");
    mod.DisplayNotificationMessage(mod.Message(mod.stringkeys.error_mcom_id));
  }
}

/** 勝利に必要な数（過半数）。3個なら2、5個なら3、7個なら4。 */
function getMajority(): number {
  return Math.floor(mcomRecords.length / 2) + 1;
}

function getDestroyedCount(team: TeamNumber): number {
  return destroyedCount[team];
}

function areAllMcomsDestroyed(): boolean {
  return mcomRecords.length > 0 && mcomRecords.every((record) => record.destroyed);
}

/** 決着後に起爆されないよう、残っている M-COM を全て停止します。 */
function disableMcoms(): void {
  for (const record of mcomRecords) {
    if (!record.destroyed) mod.EnableGameModeObjective(record.mcom, false);
  }
}

function findMcom(mcom: mod.MCOM): McomRecord | undefined {
  const id = mod.GetObjId(mcom);
  return mcomRecords.find((record) => record.id === id);
}

// ---- 起爆したチームの判定 ----

/** 決着するまで、M-COM の近くで操作中のチームを記録し続けます。 */
async function runMcomTouchWatch(): Promise<void> {
  if (CUSTOM_MCOM) return;
  const currentMatch = matchNumber;
  while (currentMatch === matchNumber && isMcomPhase()) {
    try {
      recordMcomTouches();
    } catch (error) {
      // 途中で退出した人などが原因で失敗しても、監視は続けます。
      log("ERROR in recordMcomTouches: " + error);
    }
    await mod.Wait(TOUCH_CHECK_INTERVAL);
    touchClock += TOUCH_CHECK_INTERVAL;
  }
}

function recordMcomTouches(): void {
  const operators = getAllPlayers().filter(isOperating);
  if (operators.length === 0) return;
  for (const record of mcomRecords) {
    if (record.destroyed) continue;
    const team = getNearestTeam(record, operators);
    if (team !== 0) record.lastTouch = { team, time: touchClock };
  }
}

function isOperating(player: mod.Player): boolean {
  return (
    mod.GetSoldierState(player, mod.SoldierStateBool.IsInteracting) &&
    !mod.GetSoldierState(player, mod.SoldierStateBool.IsReviving) &&
    isStandingOnField(player)
  );
}

/** candidates のうち、範囲内で M-COM に最も近い人のチーム。いなければ 0。 */
function getNearestTeam(record: McomRecord, candidates: mod.Player[]): TeamNumber {
  let nearestTeam: TeamNumber = 0;
  let nearestDistance = MCOM_ARM_RADIUS;
  for (const player of candidates) {
    const position = mod.GetSoldierState(player, mod.SoldierStateVector.GetPosition);
    const distance = mod.DistanceBetween(position, record.position);
    if (distance <= nearestDistance) {
      nearestTeam = getTeamNumber(player);
      nearestDistance = distance;
    }
  }
  return nearestTeam;
}

/** 起爆したチームを、確実な手がかりから順に調べます。 */
function findArmingTeam(record: McomRecord): TeamNumber {
  const players = getAllPlayers();
  // 1. 今まさに操作している人
  const operatingTeam = getNearestTeam(record, players.filter(isOperating));
  if (operatingTeam !== 0) return operatingTeam;
  // 2. 直前まで操作していた人
  const touchAge = touchClock - record.lastTouch.time;
  if (touchAge <= TOUCH_VALID_SECONDS) return record.lastTouch.team;
  // 3. 一番近くに立っている人
  return getNearestTeam(record, players.filter(isStandingOnField));
}

// ---- 起爆・解除・破壊の記録と通知（標準・自作の両方で使います） ----

function applyMcomArmed(record: McomRecord, team: TeamNumber): void {
  record.armedBy = team;
  log("armed id=" + record.id + " team=" + team);
  notifyMcom(record.mcom, mcomRecords.indexOf(record), "armed", team);
}

/** team は解除したチームです。 */
function applyMcomDefused(record: McomRecord, team: TeamNumber): void {
  log("defused id=" + record.id + " team=" + team);
  record.armedBy = 0;
  // 解除した人の操作を、次の起爆と取り違えないように消しておきます。
  record.lastTouch = { team: 0, time: -999 };
  notifyMcom(record.mcom, mcomRecords.indexOf(record), "defused", team);
}

/** 起爆していたチームが破壊したと数えます。 */
function applyMcomDestroyed(record: McomRecord): void {
  record.destroyed = true;
  destroyedCount[record.armedBy] += 1;
  log("destroyed id=" + record.id + " team=" + record.armedBy);
  if (record.armedBy === 0) log("ERROR: could not detect which team destroyed the MCOM");
  notifyMcom(record.mcom, mcomRecords.indexOf(record), "destroyed", record.armedBy);
}

// ---- 標準の M-COM のイベントから呼ばれる処理（CUSTOM_MCOM が false のとき） ----

function handleMcomArmed(mcom: mod.MCOM): void {
  const record = findMcom(mcom);
  if (!record || record.destroyed) return;
  applyMcomArmed(record, findArmingTeam(record));
  if (CHANGE_OWNER_WHEN_ARMED && record.armedBy !== 0) {
    mod.SetMCOMOwner(mcom, mod.GetTeam(getEnemyTeamNumber(record.armedBy)));
  }
}

function handleMcomDefused(mcom: mod.MCOM): void {
  const record = findMcom(mcom);
  if (!record || record.destroyed) return;
  applyMcomDefused(record, getEnemyTeamNumber(record.armedBy));
  if (CHANGE_OWNER_WHEN_ARMED) mod.SetMCOMOwner(mcom, mod.GetTeam(0));
}

function handleMcomDestroyed(mcom: mod.MCOM): void {
  const record = findMcom(mcom);
  if (!record || record.destroyed) return;
  applyMcomDestroyed(record);
}
;
// ============================================================
// Scoreboard.ts : スコアボード（試合中に開く成績表）
//
// 公式の2チーム用の表に、次の4列を出します。名前はゲームが自動で出します。
//   K（キル） / D（デス） / A（アシスト） / 設置数（M-COM に設置した回数）
// 列の名前は strings.json にあります。
// ============================================================

type PlayerStats = { kills: number; deaths: number; assists: number; arms: number };

/** 途中参加の人は、入った直後だと表示を受け付けないことがあるため、少し待ちます（秒）。 */
const SCOREBOARD_JOIN_WAIT = 1;

/** プレイヤーの番号（ObjId）ごとの成績。 */
const playerStats = new Map<number, PlayerStats>();

/** 表の形を決め、全員の成績を 0 にします。setupMcoms の後に呼びます。 */
function setupScoreboard(): void {
  playerStats.clear();
  mod.SetScoreboardType(mod.ScoreboardType.CustomTwoTeams);
  mod.SetScoreboardColumnNames(
    mod.Message(mod.stringkeys.board_kills),
    mod.Message(mod.stringkeys.board_deaths),
    mod.Message(mod.stringkeys.board_assists),
    mod.Message(mod.stringkeys.board_arms)
  );
  mod.SetScoreboardColumnWidths(0.5, 0.5, 0.5, 0.7);
  // キルの多い順に並べます。列の番号は 0 から数えます（0 = K）。
  mod.SetScoreboardSorting(0, false);
  updateScoreboardHeader();
  getAllPlayers().forEach(showPlayerStats);
}

/** 表の上に、チームごとの M-COM の破壊数を出します。 */
function updateScoreboardHeader(): void {
  mod.SetScoreboardHeader(
    mod.Message(mod.stringkeys.board_team, 1, getDestroyedCount(1)),
    mod.Message(mod.stringkeys.board_team, 2, getDestroyedCount(2))
  );
}

function getPlayerStats(player: mod.Player): PlayerStats {
  const id = mod.GetObjId(player);
  let stats = playerStats.get(id);
  if (!stats) {
    stats = { kills: 0, deaths: 0, assists: 0, arms: 0 };
    playerStats.set(id, stats);
  }
  return stats;
}

function showPlayerStats(player: mod.Player): void {
  attempt("show scoreboard", () => {
    if (!mod.IsPlayerValid(player)) return;
    const { kills, deaths, assists, arms } = getPlayerStats(player);
    mod.SetScoreboardPlayerValues(player, kills, deaths, assists, arms);
  });
}

/** 成績を足して、表に反映します。試合中（サドンデスを含む）だけ数えます。 */
function addPlayerStats(player: mod.Player, gain: Partial<PlayerStats>): void {
  if (!isMcomPhase()) return;
  attempt("add stats", () => {
    if (!mod.IsPlayerValid(player)) return;
    const stats = getPlayerStats(player);
    stats.kills += gain.kills ?? 0;
    stats.deaths += gain.deaths ?? 0;
    stats.assists += gain.assists ?? 0;
    stats.arms += gain.arms ?? 0;
    showPlayerStats(player);
  });
}

// ---- ゲームからの通知 ----

/** 敵を倒したとき。自滅と味方撃ちは数えません。 */
function recordKill(player: mod.Player, victim: mod.Player): void {
  if (areEnemies(player, victim)) addPlayerStats(player, { kills: 1 });
}

function recordAssist(player: mod.Player, victim: mod.Player): void {
  if (areEnemies(player, victim)) addPlayerStats(player, { assists: 1 });
}

function areEnemies(player: mod.Player, other: mod.Player): boolean {
  return mod.IsPlayerValid(player) && mod.IsPlayerValid(other) && getTeamNumber(player) !== getTeamNumber(other);
}

/** 途中参加の人の行を作ります。 */
async function showJoinedPlayer(player: mod.Player): Promise<void> {
  await mod.Wait(SCOREBOARD_JOIN_WAIT);
  showPlayerStats(player);
}

/** 番号は次に入った人が使うことがあるため、抜けた人の成績は消します。 */
function forgetPlayerStats(id: number): void {
  playerStats.delete(id);
}
;
// ============================================================
// McomHold.ts : 長押しで設置・解除する、自作の M-COM の仕組み
// （Config.ts の CUSTOM_MCOM が true のときだけ動きます）
//
// 標準の M-COM は、公式の HUD・アイコン・地図の表示用として残します。
// 標準の起爆操作は「爆弾が必要」な設定にして使えなくし、代わりに同じ場所へ
// インタラクトポイントを作って、設置・解除・爆発をこのファイルで進めます。
//
//   ボタンを押す → 押し続ける → 設置完了 → MCOM_FUSE_SECONDS 秒後に爆発
//                                  └→ 敵が押し続ける → 解除
//   ボタンを離す・離れる・倒れると、最初からやり直しです。
// ============================================================

type HoldAction = "arm" | "defuse";

type HoldOperator = {
  player: mod.Player;
  id: number;
  team: TeamNumber;
  action: HoldAction;
  /** 押し続けた秒数。 */
  seconds: number;
  /** 「操作中」の状態を一度でも確認できたか。 */
  sawInteracting: boolean;
  /** 「操作中」でなくなってからの秒数。 */
  releasedSeconds: number;
  bot: boolean;
};

type HoldSite = {
  record: McomRecord;
  point: mod.InteractPoint;
  operator: HoldOperator | undefined;
  /** 爆発までの残り秒数。設置されていないときは 0。 */
  fuseLeft: number;
  /** 一度作った音を使い回すための入れ物。 */
  sounds: Map<mod.RuntimeSpawn_Common, mod.SFX>;
};

/** 進み具合を調べる間隔（秒）。 */
const HOLD_INTERVAL = 0.1;
/** 1回に進める時間の上限（秒）。処理が止まった後に、一気に進むのを防ぎます。 */
const HOLD_MAX_STEP = 1.5;
/** 一瞬だけ「操作中」が途切れても、この秒数までは続いているとみなします。 */
const HOLD_RELEASE_GRACE = 0.3;
/** 近くの BOT を調べる間隔（秒）。 */
const HOLD_BOT_INTERVAL = 1;
/** MCOM_FUSE_SECONDS が 0 のときに使う秒数。 */
const HOLD_DEFAULT_FUSE = 60;
/** M-COM の音が届く距離（m）。 */
const HOLD_SOUND_RANGE = 60;

let holdSites: HoldSite[] = [];

/** M-COM ごとに操作する場所を作ります。setupMcoms の後に呼びます。 */
function setupMcomHold(): void {
  stopMcomHold();
  if (!CUSTOM_MCOM) return;
  const zero = mod.CreateVector(0, 0, 0);
  for (const record of mcomRecords) {
    const position = mod.Add(record.position, mod.CreateVector(0, MCOM_INTERACT_HEIGHT, 0));
    const point = mod.SpawnObject(mod.RuntimeSpawn_Common.InteractPoint, position, zero) as mod.InteractPoint;
    mod.EnableInteractPoint(point, true);
    holdSites.push({ record, point, operator: undefined, fuseLeft: 0, sounds: new Map() });
  }
  createMcomStrip(holdSites.length);
  refreshMcomStrip();
}

/** 決着時と、次の試合の準備で呼びます。 */
function stopMcomHold(): void {
  const sites = holdSites;
  holdSites = [];
  for (const site of sites) {
    cancelOperator(site);
    attempt("remove interact point", () => mod.UnspawnObject(site.point));
    for (const sound of site.sounds.values()) {
      attempt("remove sound", () => {
        mod.StopSound(sound);
        mod.UnspawnObject(sound);
      });
    }
  }
}

/** 決着するまで、設置・解除・爆発を進めます。爆発するたびに onDestroyed を呼びます。 */
async function runMcomHold(onDestroyed: () => void): Promise<void> {
  if (!CUSTOM_MCOM) return;
  const currentMatch = matchNumber;
  let last = mod.GetMatchTimeElapsed();
  let botWait = 0;
  while (currentMatch === matchNumber && isMcomPhase()) {
    // Wait の誤差がたまらないよう、試合の時計で実際に進んだ時間を測ります。
    const now = mod.GetMatchTimeElapsed();
    const step = Math.min(Math.max(now - last, 0), HOLD_MAX_STEP);
    last = now;

    for (const site of [...holdSites]) {
      attempt("tick mcom " + site.record.id, () => {
        tickOperator(site, step);
        if (tickFuse(site, step)) onDestroyed();
      });
      // 今の爆発で決着した場合は、残りの M-COM を進めません。
      if (!isMcomPhase()) return;
    }

    botWait -= step;
    if (MCOM_BOTS_CAN_ARM && botWait <= 0) {
      botWait = HOLD_BOT_INTERVAL;
      attempt("start bots", startNearbyBots);
    }
    refreshMcomStrip();
    await mod.Wait(HOLD_INTERVAL);
  }
}

// ---- 操作の開始 ----

/** インタラクトボタンが押されたとき。 */
function handleMcomInteract(player: mod.Player, point: mod.InteractPoint): void {
  if (!CUSTOM_MCOM || !isMcomPhase()) return;
  const site = holdSites.find((other) => mod.Equals(other.point, point));
  if (site) startOperator(site, player);
}

function startOperator(site: HoldSite, player: mod.Player): void {
  const { record } = site;
  // 同時に操作できるのは1人だけです。
  if (record.destroyed || site.operator || !canOperate(site, player)) return;
  const team = getTeamNumber(player);
  // 自分のチームが設置した M-COM には、何もできません。
  if (team === 0 || record.armedBy === team) return;

  const action: HoldAction = record.armedBy === 0 ? "arm" : "defuse";
  const operator: HoldOperator = {
    player, id: mod.GetObjId(player), team, action,
    seconds: 0, sawInteracting: false, releasedSeconds: 0, bot: isBot(player)
  };
  site.operator = operator;
  if (!operator.bot) attempt("show progress", () => showHoldProgress(player, operator.id, action));
  playMcomSound(site, getLoopSound(action));
}

/** BOT はボタンを押さないため、近くに来たら操作を始めたことにします。 */
function startNearbyBots(): void {
  const bots = getAllPlayers().filter((player) => isBot(player) && isStandingOnField(player));
  for (const site of holdSites) {
    for (const bot of bots) {
      if (site.operator) break;
      startOperator(site, bot);
    }
  }
}

// ---- 操作の途中 ----

function canOperate(site: HoldSite, player: mod.Player): boolean {
  if (!mod.IsPlayerValid(player) || !isStandingOnField(player)) return false;
  const position = mod.GetSoldierState(player, mod.SoldierStateVector.GetPosition);
  return mod.DistanceBetween(position, site.record.position) <= MCOM_HOLD_RADIUS;
}

function tickOperator(site: HoldSite, step: number): void {
  const operator = site.operator;
  if (!operator) return;
  if (!canOperate(site, operator.player) || hasReleased(operator, step)) {
    cancelOperator(site);
    return;
  }

  operator.seconds += step;
  const needed = operator.action === "arm" ? MCOM_ARM_SECONDS : MCOM_DEFUSE_SECONDS;
  if (operator.seconds < needed) {
    if (!operator.bot) {
      attempt("update progress", () => updateHoldProgress(operator.id, operator.seconds / needed));
    }
    return;
  }

  cancelOperator(site);
  if (operator.action === "arm") {
    completeArm(site, operator.team);
    addPlayerStats(operator.player, { arms: 1 });
  } else {
    completeDefuse(site, operator.team);
  }
}

/**
 * ボタンを離したか。
 * SDK には「離した」という通知がないため、「操作中」の状態が消えたことで判断します。
 * 「操作中」を一度も確認できない場合は、近くにいるだけで進みます。
 */
function hasReleased(operator: HoldOperator, step: number): boolean {
  if (!MCOM_REQUIRE_HOLD || operator.bot) return false;
  if (mod.GetSoldierState(operator.player, mod.SoldierStateBool.IsInteracting)) {
    if (!operator.sawInteracting) log("hold detected player=" + operator.id);
    operator.sawInteracting = true;
    operator.releasedSeconds = 0;
    return false;
  }
  if (!operator.sawInteracting) return false;
  operator.releasedSeconds += step;
  if (operator.releasedSeconds <= HOLD_RELEASE_GRACE) return false;
  log("hold released player=" + operator.id + " seconds=" + operator.seconds.toFixed(1));
  return true;
}

/** 操作を終わらせます（中断・完了の両方で使います）。 */
function cancelOperator(site: HoldSite): void {
  const operator = site.operator;
  if (!operator) return;
  site.operator = undefined;
  stopMcomSound(site, getLoopSound(operator.action));
  if (!operator.bot) attempt("hide progress", () => hideHoldProgress(operator.id));
}

// ---- 設置・解除・爆発 ----

function completeArm(site: HoldSite, team: TeamNumber): void {
  site.fuseLeft = MCOM_FUSE_SECONDS > 0 ? MCOM_FUSE_SECONDS : HOLD_DEFAULT_FUSE;
  applyMcomArmed(site.record, team);
  // 公式アイコンの色を、設置した側の色に変えます。
  mod.SetMCOMOwner(site.record.mcom, mod.GetTeam(team));
  playMcomSound(site, mod.RuntimeSpawn_Common.SFX_GameModes_Rush_Armed_OneShot3D);
  playMcomSound(site, mod.RuntimeSpawn_Common.SFX_GameModes_Rush_Alarm_SimpleLoop3D);
}

function completeDefuse(site: HoldSite, team: TeamNumber): void {
  site.fuseLeft = 0;
  applyMcomDefused(site.record, team);
  mod.SetMCOMOwner(site.record.mcom, mod.GetTeam(0));
  stopMcomSound(site, mod.RuntimeSpawn_Common.SFX_GameModes_Rush_Alarm_SimpleLoop3D);
  playMcomSound(site, mod.RuntimeSpawn_Common.SFX_GameModes_Rush_Defused_OneShot3D);
}

/** 爆発までの時間を進めます。戻り値: 今回爆発したら true */
function tickFuse(site: HoldSite, step: number): boolean {
  if (site.fuseLeft <= 0) return false;
  site.fuseLeft -= step;
  if (site.fuseLeft > 0) return false;

  site.fuseLeft = 0;
  cancelOperator(site);
  stopMcomSound(site, mod.RuntimeSpawn_Common.SFX_GameModes_Rush_Alarm_SimpleLoop3D);
  applyMcomDestroyed(site.record);
  // 壊れた M-COM は、操作も公式の表示もできなくします。
  attempt("disable mcom", () => {
    mod.EnableInteractPoint(site.point, false);
    mod.EnableGameModeObjective(site.record.mcom, false);
    mod.SetObjectiveUIEnabled(site.record.mcom, false);
  });
  attempt("explosion", () => {
    const vfx = mod.SpawnObject(mod.RuntimeSpawn_Common.FX_ArtilleryStrike_Explosion_GS,
      site.record.position, mod.CreateVector(0, 0, 0)) as mod.VFX;
    mod.EnableVFX(vfx, true);
  });
  return true;
}

/** 画面上部の A・B・C… の並びを更新します。 */
function refreshMcomStrip(): void {
  holdSites.forEach((site, index) => {
    attempt("update strip", () =>
      updateMcomStrip(index, site.record.armedBy, site.record.destroyed, Math.ceil(site.fuseLeft)));
  });
}

// ---- 音（公式のラッシュ用） ----

function getLoopSound(action: HoldAction): mod.RuntimeSpawn_Common {
  return action === "arm"
    ? mod.RuntimeSpawn_Common.SFX_GameModes_Rush_Arm_SimpleLoop3D
    : mod.RuntimeSpawn_Common.SFX_GameModes_Rush_Defusing_SimpleLoop3D;
}

function playMcomSound(site: HoldSite, kind: mod.RuntimeSpawn_Common): void {
  attempt("play sound", () => {
    const { position } = site.record;
    let sound = site.sounds.get(kind);
    if (sound === undefined) {
      sound = mod.SpawnObject(kind, position, mod.CreateVector(0, 0, 0)) as mod.SFX;
      site.sounds.set(kind, sound);
    }
    mod.PlaySound(sound, 1, position, HOLD_SOUND_RANGE);
  });
}

function stopMcomSound(site: HoldSite, kind: mod.RuntimeSpawn_Common): void {
  const sound = site.sounds.get(kind);
  if (sound !== undefined) attempt("stop sound", () => mod.StopSound(sound));
}
;
// ============================================================
// SuddenDeath.ts : サドンデス中の生存者の管理（再出撃なし）
//
// 全プレイヤー（BOT 含む）を次の3つに分けて管理します。
//   alive     … 戦場にいる。倒れたら out になる。
//   canDeploy … 開始時に未出撃だった人。あと1回だけ出撃できる。
//   out       … 脱落。もう出撃できない（ダウン中に蘇生されれば alive に戻る）。
//
// 決着の条件
//   ・残っている M-COM を先に破壊したチームの勝ち（判定は Match.ts）
//   ・片方のチームだけが全滅 → 残ったチームの勝ち
//   ・両チームとも全滅       → 引き分け
// ============================================================

type SurvivalStatus = "alive" | "canDeploy" | "out";

const survivalById = new Map<number, { player: mod.Player; status: SurvivalStatus }>();
/** どちらかが全滅した状態が続いている秒数。 */
let wipeoutSeconds = 0;

/** 前の試合の記録を消します。 */
function resetSuddenDeath(): void {
  survivalById.clear();
  wipeoutSeconds = 0;
}

/** サドンデスを開始した瞬間の処理。 */
function beginSuddenDeath(): void {
  // 全員を「戦場にいる人」と「まだ出撃できる人」に分ける
  for (const player of getAllPlayers()) {
    setSurvival(player, isStandingOnField(player) ? "alive" : "canDeploy");
  }

  mod.DisplayNotificationMessage(mod.Message(mod.stringkeys.sudden_death_start));
}

/** 状態を記録し、同時に出撃の可否も切り替えます。出撃できるのは canDeploy だけです。 */
function setSurvival(player: mod.Player, status: SurvivalStatus): void {
  survivalById.set(mod.GetObjId(player), { player, status });
  mod.EnablePlayerDeploy(player, status === "canDeploy");
}

function getSurvival(player: mod.Player): SurvivalStatus {
  return survivalById.get(mod.GetObjId(player))?.status ?? "out";
}

/** まだ戦える人数（戦場にいる人 + これから出撃できる人）。 */
function countSurvivors(team: TeamNumber): number {
  let count = 0;
  for (const { player, status } of survivalById.values()) {
    if (status !== "out" && mod.IsPlayerValid(player) && getTeamNumber(player) === team) count += 1;
  }
  return count;
}

/** 出撃しないまま制限時間を過ぎた人を脱落にします。 */
function expireDeployRights(): void {
  for (const { player, status } of [...survivalById.values()]) {
    if (status === "canDeploy" && mod.IsPlayerValid(player)) setSurvival(player, "out");
  }
}

/**
 * 全滅による決着を調べます。
 * 戻り値: 1 / 2 = 勝利チーム、0 = 引き分け、undefined = まだ続行
 */
function checkWipeout(elapsedSeconds: number): TeamNumber | undefined {
  const team1 = countSurvivors(1);
  const team2 = countSurvivors(2);
  showSurvivors(team1, team2);

  if (team1 > 0 && team2 > 0) {
    wipeoutSeconds = 0;
    return undefined;
  }
  // 相打ちを引き分けにするため、少しだけ待ってから確定する
  wipeoutSeconds += elapsedSeconds;
  if (wipeoutSeconds < WIPEOUT_CONFIRM_SECONDS) return undefined;
  if (team1 > 0) return 1;
  if (team2 > 0) return 2;
  return 0;
}

// ---- SDK イベントから呼ばれる処理（サドンデス中のみ） ----

function handleSuddenDeathDeployed(player: mod.Player): void {
  if (getSurvival(player) === "canDeploy") {
    setSurvival(player, "alive");
    return;
  }
  if (getSurvival(player) === "alive") return;
  // 出撃禁止が効かなかった場合の保険。特に BOT を想定しています。
  log("blocked redeploy id=" + mod.GetObjId(player));
  setSurvival(player, "out");
  mod.UndeployPlayer(player);
}

/** 死亡・ダウン・出撃画面へ戻ったとき。canDeploy の人の権利は減らしません。 */
function handleSuddenDeathDown(player: mod.Player): void {
  if (getSurvival(player) !== "canDeploy") setSurvival(player, "out");
}

/** 蘇生は「再出撃」ではないため、認めます。 */
function handleSuddenDeathRevived(player: mod.Player): void {
  setSurvival(player, "alive");
}

/** 途中参加は見学扱いです（抜けて入り直す復活を防ぐため）。 */
function handleSuddenDeathJoined(player: mod.Player): void {
  setSurvival(player, "out");
}

function handleSuddenDeathLeft(playerId: number): void {
  survivalById.delete(playerId);
}
;
// ============================================================
// Match.ts : 試合全体の流れと勝敗の判定
//
//   開始 → シャッフル → 通常の試合 ─┬→ 過半数を破壊          → 勝利
//                                    └→ 時間切れ ─┬→ 破壊数に差 → 勝利
//                                                 └→ 同数        → サドンデス → 勝利 / 引き分け
//
//   サドンデスでは、残っている M-COM を先に1個破壊したチームが勝ちます。
// ============================================================

/** 通常の試合を時間切れとみなす残り秒数。Portal の40分のうち、最後の10分をサドンデスに使います。 */
const TIME_UP_REMAINING = 600;
/** サドンデスを引き分けで終える残り秒数。0 になるとゲーム側が終了処理に入るため、直前で止めます。 */
const SUDDEN_DEATH_END_REMAINING = 1;
/** サドンデスの全滅判定を行う間隔（秒）。 */
const SUDDEN_DEATH_INTERVAL = 0.25;

/** 残り時間が正常に動いているのを確認できたか（開始直後の誤判定防止）。 */
let clockStarted = false;

/** 試合開始。 */
async function startMatch(): Promise<void> {
  beginNewMatch();
  const currentMatch = matchNumber;
  clockStarted = false;

  mod.EnableAllPlayerDeploy(false);
  try {
    createHud();
    setupMcoms();
    setupMcomHold();
    attempt("setup scoreboard", setupScoreboard);
    resetSuddenDeath();
    updateScore();
    if (SHUFFLE_ENABLED) await runTeamShuffle();
  } catch (error) {
    log("ERROR in startMatch: " + error);
  } finally {
    // 途中で失敗しても「誰も出撃できない」状態だけは必ず避けます。
    if (currentMatch === matchNumber && phase === "opening") {
      setPhase("playing");
      void runMcomTouchWatch();
      void runMcomHold(judgeAfterDestroyed);
      mod.EnableAllPlayerDeploy(true);
      setHudInfoVisible(false);
    }
  }
}

/** 毎フレーム呼ばれます。 */
function tickMatch(): void {
  if (phase !== "playing") return;
  if (mod.GetMatchTimeRemaining() > TIME_UP_REMAINING) clockStarted = true;
  else if (clockStarted) handleTimeUp();
}

/** Portal のスコアと画面表示を、現在の破壊数に合わせます。 */
function updateScore(): void {
  const team1 = getDestroyedCount(1);
  const team2 = getDestroyedCount(2);
  mod.SetGameModeTargetScore(getMajority());
  mod.SetGameModeScore(mod.GetTeam(1), team1);
  mod.SetGameModeScore(mod.GetTeam(2), team2);
  showMcomScore(team1, team2, getMajority());
  attempt("update scoreboard", updateScoreboardHeader);
}

/** M-COM が破壊されるたびに、決着したかを調べます。 */
function judgeAfterDestroyed(): void {
  updateScore();
  if (phase === "suddenDeath") {
    // 同数から始まるので、1個でも多く破壊した方が勝ちです。
    if (getDestroyedCount(1) > getDestroyedCount(2)) void finishMatch(1);
    else if (getDestroyedCount(2) > getDestroyedCount(1)) void finishMatch(2);
    return;
  }
  if (getDestroyedCount(1) >= getMajority()) void finishMatch(1);
  else if (getDestroyedCount(2) >= getMajority()) void finishMatch(2);
  // 過半数に届かないまま全て壊れた場合。同数なら何もせず、時間切れ（30分）を待ちます。
  // サドンデスに入るのは時間切れのときだけです。
  else if (areAllMcomsDestroyed() && getDestroyedCount(1) !== getDestroyedCount(2)) judgeByCount();
}

/** 時間切れ。 */
function handleTimeUp(): void {
  if (phase !== "playing") return;
  log("time up");
  judgeByCount();
}

/** 破壊数の多い方を勝ちとし、同数ならサドンデスに入ります。 */
function judgeByCount(): void {
  const team1 = getDestroyedCount(1);
  const team2 = getDestroyedCount(2);
  if (team1 > team2) void finishMatch(1);
  else if (team2 > team1) void finishMatch(2);
  else void runSuddenDeath();
}

/** サドンデスを開始し、決着まで見守ります。 */
async function runSuddenDeath(): Promise<void> {
  const currentMatch = matchNumber;
  setPhase("suddenDeath");
  beginSuddenDeath();
  showHudInfo(mod.Message(mod.stringkeys.sudden_death_rule));

  // 未出撃の人の出撃期限を判定するため、サドンデスの経過時間を数えます。
  let elapsed = 0;
  let deployClosed = SUDDEN_DEATH_DEPLOY_LIMIT <= 0;
  while (currentMatch === matchNumber && phase === "suddenDeath") {
    showSuddenDeathTime(mod.GetMatchTimeRemaining());
    const winner = checkWipeout(SUDDEN_DEATH_INTERVAL);
    if (winner !== undefined) {
      void finishMatch(winner);
      return;
    }
    if (mod.GetMatchTimeRemaining() <= SUDDEN_DEATH_END_REMAINING) {
      void finishMatch(0);
      return;
    }
    await mod.Wait(SUDDEN_DEATH_INTERVAL);
    elapsed += SUDDEN_DEATH_INTERVAL;
    if (!deployClosed && phase === "suddenDeath" && elapsed >= SUDDEN_DEATH_DEPLOY_LIMIT) {
      deployClosed = true;
      expireDeployRights();
    }
  }
}

/** 決着。winner が 0 なら引き分けです。2回呼ばれても、最初の1回だけ有効です。 */
async function finishMatch(winner: TeamNumber): Promise<void> {
  if (phase === "ended") return;
  const currentMatch = matchNumber;
  setPhase("ended");
  log("winner=" + winner);
  mod.PauseGameModeTime(true);
  stopMcomHold();
  disableMcoms();
  if (winner === 0) {
    showHudInfo(mod.Message(mod.stringkeys.result_draw));
  } else {
    showHudInfo(mod.Message(mod.stringkeys.result_win, winner));
    notifyTeams(winner, mod.Message(mod.stringkeys.result_friendly), mod.Message(mod.stringkeys.result_enemy));
  }

  await mod.Wait(RESULT_SECONDS);
  // SDK の仕様で、チーム 0 を渡すと引き分けになります。
  if (currentMatch === matchNumber) mod.EndGameMode(mod.GetTeam(winner));
}
;
// ============================================================
// Main.ts : ゲームからの通知（SDK イベント）の受付窓口
//
// ここにはルールを書かず、「どのイベントで、どの処理を呼ぶか」だけを書きます。
// export function にできるのは、SDK が決めた名前のイベントだけです。
// ============================================================

// ---- 試合 ----

export async function OnGameModeStarted(): Promise<void> {
  await startMatch();
}

export function OngoingGlobal(): void {
  tickMatch();
}

/** 通常は tickMatch が先に時間切れを検出します。これは保険です。 */
export function OnTimeLimitReached(): void {
  handleTimeUp();
}

export function OnGameModeEnding(): void {
  if (phase !== "ended") setPhase("ended");
}

// ---- M-COM（通常の試合中とサドンデス中） ----

/** 自作の M-COM（CUSTOM_MCOM が true のとき）。 */
export function OnPlayerInteract(eventPlayer: mod.Player, eventInteractPoint: mod.InteractPoint): void {
  handleMcomInteract(eventPlayer, eventInteractPoint);
}

/** ここから下の3つは、標準の M-COM を使うとき（CUSTOM_MCOM が false のとき）だけ処理します。 */
function usesNativeMcom(): boolean {
  if (CUSTOM_MCOM) log("ERROR: unexpected native MCOM event");
  return !CUSTOM_MCOM && isMcomPhase();
}

export function OnMCOMArmed(eventMCOM: mod.MCOM): void {
  if (usesNativeMcom()) handleMcomArmed(eventMCOM);
}

export function OnMCOMDefused(eventMCOM: mod.MCOM): void {
  if (usesNativeMcom()) handleMcomDefused(eventMCOM);
}

export function OnMCOMDestroyed(eventMCOM: mod.MCOM): void {
  if (!usesNativeMcom()) return;
  handleMcomDestroyed(eventMCOM);
  judgeAfterDestroyed();
}

// ---- プレイヤー（BOT でも同じイベントが来ます） ----

export function OnPlayerDeployed(eventPlayer: mod.Player): void {
  if (phase === "suddenDeath") handleSuddenDeathDeployed(eventPlayer);
  showPlayerStats(eventPlayer);
}

export function OnMandown(eventPlayer: mod.Player, _eventOtherPlayer: mod.Player): void {
  if (phase === "suddenDeath") handleSuddenDeathDown(eventPlayer);
}

export function OnPlayerDied(
  eventPlayer: mod.Player,
  _eventOtherPlayer: mod.Player,
  _eventDeathType: mod.DeathType,
  _eventWeaponUnlock: mod.WeaponUnlock
): void {
  addPlayerStats(eventPlayer, { deaths: 1 });
  if (phase === "suddenDeath") handleSuddenDeathDown(eventPlayer);
}

export function OnPlayerEarnedKill(
  eventPlayer: mod.Player,
  eventOtherPlayer: mod.Player,
  _eventDeathType: mod.DeathType,
  _eventWeaponUnlock: mod.WeaponUnlock
): void {
  recordKill(eventPlayer, eventOtherPlayer);
}

export function OnPlayerEarnedKillAssist(eventPlayer: mod.Player, eventOtherPlayer: mod.Player): void {
  recordAssist(eventPlayer, eventOtherPlayer);
}

export function OnPlayerUndeploy(eventPlayer: mod.Player): void {
  if (phase === "suddenDeath") handleSuddenDeathDown(eventPlayer);
}

export function OnRevived(eventPlayer: mod.Player, _eventOtherPlayer: mod.Player): void {
  if (phase === "suddenDeath") handleSuddenDeathRevived(eventPlayer);
}

export function OnPlayerJoinGame(eventPlayer: mod.Player): void {
  if (phase === "suddenDeath") handleSuddenDeathJoined(eventPlayer);
  void showJoinedPlayer(eventPlayer);
}

export function OnPlayerLeaveGame(eventNumber: number): void {
  if (phase === "suddenDeath") handleSuddenDeathLeft(eventNumber);
  forgetPlayerStats(eventNumber);
}
;
