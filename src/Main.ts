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
