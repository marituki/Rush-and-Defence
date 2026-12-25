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
