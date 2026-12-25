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
