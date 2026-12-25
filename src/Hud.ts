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
