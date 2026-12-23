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
