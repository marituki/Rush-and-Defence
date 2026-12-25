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
