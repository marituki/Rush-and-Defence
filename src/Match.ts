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
