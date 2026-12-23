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
