import type {NewsItemSummary,WorldStateSnapshot} from './worldstate';

export type PatchFreshnessStatus = 'new-patch-detected' | 'up-to-date' | 'offline-unknown';

export interface PatchFreshnessReport {
  status: PatchFreshnessStatus;
  catalogCheckedAt: string;
  latestPatch: NewsItemSummary | null;
  latestDispositionNotice: NewsItemSummary | null;
  recentPatches: NewsItemSummary[];
  headline: string;
  detail: string;
}

const PATCH_TITLE_RE =
  /(hotfix|update\s*\d|prime\s*access|dev\s*workshop|riven|disposition|热修|更新|补丁|倾向|改版|重做)/i;

const DISPOSITION_RE = /(riven|disposition|prime\s*access|裂罅|倾向)/i;

export const PATCH_VOLATILITY_GUIDE = [
  {
    title: '会随版本 / 热补自动实时同步的数据',
    items: [
      'WFCD 世界状态（循环、裂缝、仲裁、执刑官、科研、钢铁回廊、官方更新公告）',
      '武器实时面板（暴击率 / 暴伤 / 触发率）与精确裂罅倾向（omegaAttenuation）',
      'DE 官方每周 PC 紫卡成交统计（weeklyRivensPC.json）与全中文 42,502 条掉落表',
    ],
  },
  {
    title: '大版本或热补后可能变动、需结合补丁公告复核的内容',
    items: [
      '裂罅倾向调整：DE 通常每 ~3 个月随新 Prime Access 调整一次（直接影响紫卡数值上限）',
      '集团卡 / 赋能 / 战甲联动热修（例如酸性弹药、伤害衰减、显赫武器或同伴羁绊规则微调）',
      '新版本加入的新赋能、新镀层/异况卡或新灵化底座可能替代旧配卡槽位',
    ],
  },
] as const;

function parseDateMs(isoOrYmd: string | null | undefined): number | null {
  if (!isoOrYmd) return null;
  const trimmed = isoOrYmd.trim();
  // Treat date-only YYYY-MM-DD conservatively as start of UTC day so same-day hotfixes are never missed
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const ms = Date.parse(`${trimmed}T00:00:00.000Z`);
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

export function formatPatchDateShort(iso: string | null): string {
  if (!iso) return '近期';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso.slice(0, 10);
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Compares live official DE news/patch notes from WFCD worldstate against our static guide
 * verification date so players immediately know if a new update or hotfix may affect builds or Riven dispositions.
 */
export function analyzePatchFreshness(
  worldState: Pick<WorldStateSnapshot, 'news'> | null | undefined,
  catalogCheckedAt: string,
): PatchFreshnessReport {
  const news = worldState?.news ?? [];
  const patchItems = news
    .filter(item => item.isUpdate || PATCH_TITLE_RE.test(item.title))
    .sort((a, b) => (parseDateMs(b.date) ?? 0) - (parseDateMs(a.date) ?? 0));

  const latestPatch = patchItems[0] ?? null;
  const latestDispositionNotice =
    patchItems.find(item => DISPOSITION_RE.test(item.title)) ?? null;
  const recentPatches = patchItems.slice(0, 3);

  if (!worldState) {
    return {
      status: 'offline-unknown',
      catalogCheckedAt,
      latestPatch: null,
      latestDispositionNotice: null,
      recentPatches: [],
      headline: `静态配卡核验基线：${catalogCheckedAt}（同步世界状态后可自动监测 DE 最新版本/热补）`,
      detail:
        '武器实时面板、裂罅倾向与紫卡周行情均直接联网拉取官方/开源接口；静态配卡与大嘴/模式攻略若遇游戏大版本热补，建议同步后查看官网补丁公告。',
    };
  }

  if (!latestPatch) {
    return {
      status: 'up-to-date',
      catalogCheckedAt,
      latestPatch: null,
      latestDispositionNotice: null,
      recentPatches: [],
      headline: `静态配卡核验日期：${catalogCheckedAt}（当前世界状态未发现更新于此后的热补公告）`,
      detail: '武器面板、裂罅倾向与掉落表会在强制刷新时自动拉取最新游戏数据。',
    };
  }

  const patchMs = parseDateMs(latestPatch.date);
  const checkedMs = parseDateMs(catalogCheckedAt);
  const dateLabel = formatPatchDateShort(latestPatch.date);

  if (patchMs !== null && checkedMs !== null && patchMs > checkedMs) {
    return {
      status: 'new-patch-detected',
      catalogCheckedAt,
      latestPatch,
      latestDispositionNotice,
      recentPatches,
      headline: `🔔 检测到官网已发布新补丁：${latestPatch.title}（${dateLabel}）`,
      detail: `该公告晚于本页静态配卡核验日期（${catalogCheckedAt}）。点下方「清缓存重拉实时数据」可立刻同步新补丁后的武器面板与裂罅倾向，静态配卡交互（集团卡/赋能/数值改动）请结合官方更新说明核对。`,
    };
  }

  return {
    status: 'up-to-date',
    catalogCheckedAt,
    latestPatch,
    latestDispositionNotice,
    recentPatches,
    headline: `✓ 已同步最新官方补丁动态：${latestPatch.title}（${dateLabel}）`,
    detail: `静态攻略核验日期：${catalogCheckedAt}。若刚打完热补或新 Prime 调整裂罅倾向，可随时点右侧按钮清除本地 24h 缓存重拉最新面板与倾向。`,
  };
}
