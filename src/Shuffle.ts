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
