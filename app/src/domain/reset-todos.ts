import type {WorldStateSnapshot} from './worldstate';

export type TodoCadence = 'daily' | 'weekly';

export interface ResetTodoItem {
  id: string;
  cadence: TodoCadence;
  title: string;
  subtitle: string;
  cycleKey: string;
  resetHint: string;
  highlight?: boolean;
}

/**
 * Returns YYYY-MM-DD in UTC (Warframe daily reset at 00:00 UTC / 08:00 Beijing).
 */
export function getUtcDailyKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Returns YYYY-MM-DD of the most recent Monday 00:00 UTC (Warframe weekly reset).
 */
export function getUtcWeeklyKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const utcDay = d.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const daysSinceMonday = (utcDay + 6) % 7;
  const mondayMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - daysSinceMonday);
  return getUtcDailyKey(mondayMs);
}

/**
 * Sortie resets daily at 17:00 UTC (01:00 Beijing next day).
 * When live worldstate provides an unexpired sortie expiry, use it as the exact cycle key.
 */
export function getSortieCycleKey(worldState: WorldStateSnapshot | null, nowMs = Date.now()): string {
  const expiry = worldState?.sortie?.expiry;
  if (expiry && Number.isFinite(Date.parse(expiry)) && Date.parse(expiry) > nowMs) {
    return `sortie:${expiry}`;
  }
  const shiftedMs = nowMs - 17 * 60 * 60 * 1000;
  return `sortie-utc17:${getUtcDailyKey(shiftedMs)}`;
}

export function getNextUtcDailyResetIso(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const nextMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
  return new Date(nextMs).toISOString();
}

export function getNextUtcWeeklyResetIso(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const utcDay = d.getUTCDay();
  const daysSinceMonday = (utcDay + 6) % 7;
  const nextMondayMs = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate() - daysSinceMonday + 7,
    0,
    0,
    0,
  );
  return new Date(nextMondayMs).toISOString();
}

export function buildResetTodos(
  worldState: WorldStateSnapshot | null,
  nowMs = Date.now(),
): ResetTodoItem[] {
  const dailyKey = `daily:${getUtcDailyKey(nowMs)}`;
  const weeklyKey = `weekly:${getUtcWeeklyKey(nowMs)}`;
  const sortieKey = getSortieCycleKey(worldState, nowMs);
  const archonKey =
    worldState?.archonHunt?.expiry && Date.parse(worldState.archonHunt.expiry) > nowMs
      ? `archon:${worldState.archonHunt.expiry}`
      : weeklyKey;

  const sortieSubtitle = worldState?.sortie
    ? `${worldState.sortie.boss} · ${worldState.sortie.variants.map(v => v.missionType.split('（')[0]).join(' → ')}`
    : '每天 UTC 17:00（北京时间次日 01:00）自动复位';

  const archonSubtitle = worldState?.archonHunt
    ? `本周：${worldState.archonHunt.boss}（源力石必拿）`
    : '每周一 UTC 00:00（北京时间 08:00）自动复位';

  const circuitSpSubtitle = worldState?.duviriCircuit?.steelPathIncarnons.length
    ? `本周灵化：${worldState.duviriCircuit.steelPathIncarnons.map(n => n.split('（')[0]).join(' / ')}`
    : '每周自选 2 把灵化之源（同步世界状态可显示本周名单）';

  const circuitNormalSubtitle = worldState?.duviriCircuit?.normalWarframes.length
    ? `本周战甲：${worldState.duviriCircuit.normalWarframes.join(' / ')}`
    : '每周 3 选 1 战甲蓝图（适合补齐大嘴移植或水段位）';

  const teshinSubtitle = worldState?.steelPath
    ? `本周泰辛：${worldState.steelPath.currentRewardZh}（${worldState.steelPath.cost} 钢铁精华）`
    : '同步世界状态可显示本周泰辛商店轮换（暗影福马/赤毒/紫卡）';

  const archimedeaSubtitle = worldState?.archimedeas?.length
    ? `本周已同步 ${worldState.archimedeas.length} 套科研任务（高收益源力石/赋能）`
    : '深层科研 + 时光科研（每周高价值源力石与赋能来源）';

  const calendarSubtitle = worldState?.calendar
    ? `当前霍瓦尼亚季节：${worldState.calendar.seasonZh}（每周日历奖励）`
    : '霍瓦尼亚 1999 每周日历奖励（福马/催化剂/源力石等）';

  return [
    {
      id: 'daily-sortie',
      cadence: 'daily',
      title: '每日突击（Sortie）',
      subtitle: sortieSubtitle,
      cycleKey: sortieKey,
      resetHint: 'UTC 17:00 重置',
    },
    {
      id: 'daily-sp-incursions',
      cadence: 'daily',
      title: '钢铁之路每日 6 侵袭',
      subtitle: '每日 6 个固定节点，每把稳定 +5 钢铁精华（共 30 精华）',
      cycleKey: dailyKey,
      resetHint: 'UTC 00:00 重置',
    },
    {
      id: 'daily-standing',
      cadence: 'daily',
      title: '集团与平原每日声望',
      subtitle: '六人组 / 扎里曼 / 解剖圣所 / 开放世界每日声望上限',
      cycleKey: dailyKey,
      resetHint: 'UTC 00:00 重置',
    },
    {
      id: 'daily-focus',
      cadence: 'daily',
      title: '指挥官每日专精上限',
      subtitle: '结合钢铁回廊 / 圣殿突袭顺手刷满日常专精',
      cycleKey: dailyKey,
      resetHint: 'UTC 00:00 重置',
    },
    {
      id: 'weekly-archon',
      cadence: 'weekly',
      title: '执刑官猎杀（源力石）',
      subtitle: archonSubtitle,
      cycleKey: archonKey,
      resetHint: '周一 UTC 00:00',
      highlight: true,
    },
    {
      id: 'weekly-circuit-sp',
      cadence: 'weekly',
      title: '钢铁无尽回廊（灵化之源）',
      subtitle: circuitSpSubtitle,
      cycleKey: weeklyKey,
      resetHint: '周一 UTC 00:00',
      highlight: true,
    },
    {
      id: 'weekly-archimedea',
      cadence: 'weekly',
      title: '深层科研 & 时光科研',
      subtitle: archimedeaSubtitle,
      cycleKey: weeklyKey,
      resetHint: '周一 UTC 00:00',
      highlight: true,
    },
    {
      id: 'weekly-teshin',
      cadence: 'weekly',
      title: '泰辛钢铁每周商店',
      subtitle: teshinSubtitle,
      cycleKey: weeklyKey,
      resetHint: '周一 UTC 00:00',
      highlight: Boolean(
        worldState?.steelPath &&
          /umbra|forma|kuva/i.test(worldState.steelPath.currentRewardEn),
      ),
    },
    {
      id: 'weekly-netracells',
      cadence: 'weekly',
      title: '深溯池（Netracells）',
      subtitle: '解剖圣所每周 5 次搜寻脉冲（与深层科研共用 2 次）',
      cycleKey: weeklyKey,
      resetHint: '周一 UTC 00:00',
    },
    {
      id: 'weekly-1999',
      cadence: 'weekly',
      title: '1999 霍瓦尼亚日历周常',
      subtitle: calendarSubtitle,
      cycleKey: weeklyKey,
      resetHint: '周一 UTC 00:00',
    },
    {
      id: 'weekly-circuit-normal',
      cadence: 'weekly',
      title: '普通无尽回廊（战甲）',
      subtitle: circuitNormalSubtitle,
      cycleKey: weeklyKey,
      resetHint: '周一 UTC 00:00',
    },
    {
      id: 'weekly-ironwake',
      cadence: 'weekly',
      title: '钢铁守望 / 鸟三每周兑换',
      subtitle: '地球钢铁守望裂罅碎块换 2 张紫卡 + 3.5万赤毒；鸟三羽毛换源力石',
      cycleKey: weeklyKey,
      resetHint: '周一 UTC 00:00',
    },
  ];
}

export type ResetTodoCompletionMap = Record<string, string>;

export function isTodoCompleted(
  saved: ResetTodoCompletionMap,
  item: ResetTodoItem,
): boolean {
  return saved[item.id] === item.cycleKey;
}

export function toggleTodoCompletion(
  saved: ResetTodoCompletionMap,
  item: ResetTodoItem,
): ResetTodoCompletionMap {
  const next = {...saved};
  if (next[item.id] === item.cycleKey) {
    delete next[item.id];
  } else {
    next[item.id] = item.cycleKey;
  }
  return next;
}
