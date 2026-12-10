import {useEffect,useMemo,useState,type ReactNode} from 'react';
import type {Catalog,ProfileDocument} from '../domain/model';
import type {ActionCatalogs} from '../domain/actions';
import {
  CREDIBILITY_LABELS,
  RECOMMENDATION_LABELS,
  type ActivityReviewRecord,
} from '../domain/activity-review';
import {
  filterActiveSnapshot,
  formatRemaining,
  getCacheFreshness,
  isExpired,
  type WorldStateSnapshot,
} from '../domain/worldstate';
import {
  buildResetTodos,
  getNextUtcDailyResetIso,
  getNextUtcWeeklyResetIso,
  isTodoCompleted,
  toggleTodoCompletion,
  type ResetTodoCompletionMap,
  type TodoCadence,
} from '../domain/reset-todos';
import {
  buildConsoleCandidates,
  createEmptySessionPlan,
  sortConsoleCandidates,
  type ConsoleCandidate,
  type ConsoleNavTarget,
  type DailySessionPlan,
  type SessionPreference,
} from '../domain/session-planner';
import type {PlannerDB} from '../storage/db';
import {loadDailySessionPlan,saveDailySessionPlan} from '../storage/session-plan-store';
import {
  deleteActivityReview,
  loadActivityReviews,
  saveActivityReview,
  type ActivityReviewMap,
} from '../storage/activity-review-store';
import {
  CONSOLE_SECTION_LABELS,
  defaultConsoleLayout,
  loadConsoleLayout,
  loadResetTodoState,
  saveConsoleLayout,
  saveResetTodoState,
  type ConsoleLayoutPrefs,
  type ConsoleSectionId,
} from '../storage/console-prefs';
import type {PinnedWikiTarget} from '../storage/pinned-targets-store';
import {ActivityReviewPanel} from './ActivityReviewPanel';
import {ArbitrationPanel} from './ArbitrationPanel';

interface Props {
  db?: PlannerDB;
  profile?: ProfileDocument;
  catalog: Readonly<Catalog>;
  actionCatalogs: ActionCatalogs;
  worldState: WorldStateSnapshot | null;
  worldStateLoading: boolean;
  worldStateError: string;
  online: boolean;
  busy?: boolean;
  pinnedTargets?: PinnedWikiTarget[];
  onRemovePinnedTarget?: (id: string) => void;
  onOpenWiki?: (target?: PinnedWikiTarget) => void;
  onOpenWikiQuery?: (query: string) => void;
  onBumpMasteryRank?: () => void;
  onSyncWorldState: () => void;
  onNavigate: (target: ConsoleNavTarget) => void;
  onCreateProfile: (template: boolean) => void;
}

const PREF_LABELS: Record<SessionPreference | 'normal', string> = {
  normal: '普通',
  priority: '优先做',
  done_today: '今日已完成',
  deferred: '暂时不做',
  skip: '不想刷',
};

const ELIGIBILITY_LABELS = {
  ready: '可推进',
  'missing-prereq': '可能缺前置',
  unverified: '需核实前置',
} as const;

function formatClock(iso: string | null | undefined): string {
  if (!iso) return '未知';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '未知';
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function SessionConsolePage({
  db,
  profile,
  catalog,
  actionCatalogs,
  worldState,
  worldStateLoading,
  worldStateError,
  online,
  busy = false,
  pinnedTargets = [],
  onRemovePinnedTarget,
  onOpenWiki,
  onOpenWikiQuery,
  onBumpMasteryRank,
  onSyncWorldState,
  onNavigate,
  onCreateProfile,
}: Props) {
  const defaultBudget = profile?.dailyMinutes ?? null;
  const [plan, setPlan] = useState<DailySessionPlan>(() => createEmptySessionPlan(defaultBudget));
  const [reviews, setReviews] = useState<ActivityReviewMap>({});
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<'all' | 'profile' | 'worldstate'>('all');
  const [fissureFilter, setFissureFilter] = useState<'all' | 'steel' | 'normal' | 'omnia'>('all');
  const [showSkipped, setShowSkipped] = useState(false);
  const [worldTab, setWorldTab] = useState<'cycles' | 'events' | 'missions' | 'invasions' | 'news'>('cycles');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // P1: UTC auto-resetting daily/weekly todos + customizable console section order/visibility
  const [todoDoneMap, setTodoDoneMap] = useState<ResetTodoCompletionMap>(() => loadResetTodoState());
  const [todoCadenceFilter, setTodoCadenceFilter] = useState<'all' | TodoCadence>('all');
  const [layoutPrefs, setLayoutPrefs] = useState<ConsoleLayoutPrefs>(() => loadConsoleLayout());
  const [showLayoutEditor, setShowLayoutEditor] = useState(false);
  const [reviewDrawerOpen, setReviewDrawerOpen] = useState(false);
  const [arbiDrawerOpen, setArbiDrawerOpen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    if (!db) {
      setPlan(createEmptySessionPlan(defaultBudget));
      return;
    }
    void loadDailySessionPlan(db, profile?.id, defaultBudget).then(loaded => {
      if (active) setPlan(loaded);
    });
    return () => {
      active = false;
    };
  }, [db, profile?.id, defaultBudget]);

  useEffect(() => {
    let active = true;
    if (!db) return;
    void loadActivityReviews(db).then(loaded => {
      if (active) setReviews(loaded);
    });
    return () => {
      active = false;
    };
  }, [db]);

  function updatePlan(updater: (prev: DailySessionPlan) => DailySessionPlan) {
    setPlan(prev => {
      const next = {...updater(prev), updatedAt: new Date().toISOString()};
      if (db && !db.unavailable) {
        void saveDailySessionPlan(db, profile?.id, next);
      }
      return next;
    });
  }

  async function handleSaveReview(record: ActivityReviewRecord) {
    if (db && !db.unavailable) {
      const updated = await saveActivityReview(db, record);
      setReviews(updated);
    } else {
      setReviews(prev => ({...prev, [record.eventId]: record}));
    }
  }

  async function handleDeleteReview(eventId: string) {
    if (db && !db.unavailable) {
      const updated = await deleteActivityReview(db, eventId);
      setReviews(updated);
    } else {
      setReviews(prev => {
        const next = {...prev};
        delete next[eventId];
        return next;
      });
    }
  }

  function jumpToReviewEditor(eventId: string) {
    setReviewDrawerOpen(true);
    setEditingEventId(eventId);
    requestAnimationFrame(() => {
      document.querySelector('.activity-review-panel')?.scrollIntoView({block: 'start', behavior: 'smooth'});
    });
  }

  function updateLayout(updater: (prev: ConsoleLayoutPrefs) => ConsoleLayoutPrefs) {
    setLayoutPrefs(prev => {
      const next = updater(prev);
      saveConsoleLayout(next);
      return next;
    });
  }

  function moveSection(id: ConsoleSectionId, delta: -1 | 1) {
    updateLayout(prev => {
      const idx = prev.order.indexOf(id);
      if (idx < 0) return prev;
      const target = idx + delta;
      if (target < 0 || target >= prev.order.length) return prev;
      const nextOrder = [...prev.order];
      [nextOrder[idx], nextOrder[target]] = [nextOrder[target], nextOrder[idx]];
      return {...prev, order: nextOrder};
    });
  }

  function toggleSectionHidden(id: ConsoleSectionId) {
    updateLayout(prev => {
      const exists = prev.hidden.includes(id);
      return {
        ...prev,
        hidden: exists ? prev.hidden.filter(x => x !== id) : [...prev.hidden, id],
      };
    });
  }

  const resetTodos = useMemo(() => buildResetTodos(worldState, nowMs), [worldState, nowMs]);
  const resetTodoDoneCount = useMemo(
    () => resetTodos.filter(item => isTodoCompleted(todoDoneMap, item)).length,
    [resetTodos, todoDoneMap],
  );
  const visibleResetTodos = useMemo(() => {
    return resetTodos.filter(item => {
      if (todoCadenceFilter !== 'all' && item.cadence !== todoCadenceFilter) return false;
      if (layoutPrefs.hideCompletedTodos && isTodoCompleted(todoDoneMap, item)) return false;
      return true;
    });
  }, [resetTodos, todoCadenceFilter, layoutPrefs.hideCompletedTodos, todoDoneMap]);

  const highValueInvasions = useMemo(
    () => (worldState?.invasions ?? []).filter(inv => inv.highValue),
    [worldState],
  );

  const freshness = getCacheFreshness(worldState?.meta, nowMs);
  const activeWorld = useMemo(
    () => (worldState ? filterActiveSnapshot(worldState, nowMs) : null),
    [worldState, nowMs],
  );

  const filteredFissures = useMemo(() => {
    const base = activeWorld?.activeFissures ?? [];
    if (fissureFilter === 'steel') return base.filter(f => f.isHard);
    if (fissureFilter === 'normal') return base.filter(f => !f.isHard);
    if (fissureFilter === 'omnia') return base.filter(f => f.tier === 'Omnia');
    return base;
  }, [activeWorld, fissureFilter]);

  const rawCandidates = useMemo(
    () => buildConsoleCandidates(profile, catalog, actionCatalogs, worldState, nowMs, reviews, pinnedTargets),
    [profile, catalog, actionCatalogs, worldState, nowMs, reviews, pinnedTargets],
  );

  const sortedCandidates = useMemo(
    () => sortConsoleCandidates(rawCandidates, plan.preferences),
    [rawCandidates, plan.preferences],
  );

  const candidateById = useMemo(
    () => new Map(rawCandidates.map(c => [c.id, c])),
    [rawCandidates],
  );

  const visibleCandidates = useMemo(() => {
    return sortedCandidates.filter(c => {
      const pref = plan.preferences[c.id] as SessionPreference | undefined;
      if (!showSkipped && pref === 'skip') return false;
      if (filterKind === 'profile') {
        return c.sourceKind === 'profile-action' || c.sourceKind === 'tree-progress';
      }
      if (filterKind === 'worldstate') {
        return (
          c.sourceKind === 'worldstate-cycle' ||
          c.sourceKind === 'worldstate-event' ||
          c.sourceKind === 'worldstate-timed'
        );
      }
      return true;
    });
  }, [sortedCandidates, plan.preferences, showSkipped, filterKind]);

  const bucketIds = useMemo(() => new Set(plan.items.map(i => i.candidateId)), [plan.items]);
  const completedCount = useMemo(() => plan.items.filter(i => i.done).length, [plan.items]);

  function addToBucket(candidate: ConsoleCandidate) {
    updatePlan(prev => {
      if (prev.items.some(i => i.candidateId === candidate.id)) return prev;
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            candidateId: candidate.id,
            manualMinutes: null,
            done: false,
            addedAt: new Date().toISOString(),
          },
        ],
      };
    });
  }

  function removeFromBucket(candidateId: string) {
    updatePlan(prev => ({
      ...prev,
      items: prev.items.filter(i => i.candidateId !== candidateId),
    }));
  }

  function toggleBucketDone(candidateId: string) {
    updatePlan(prev => {
      const target = prev.items.find(i => i.candidateId === candidateId);
      const nextDone = target ? !target.done : false;
      const nextPrefs = {...prev.preferences};
      if (nextDone) nextPrefs[candidateId] = 'done_today';
      else if (nextPrefs[candidateId] === 'done_today') delete nextPrefs[candidateId];
      return {
        ...prev,
        items: prev.items.map(i => (i.candidateId === candidateId ? {...i, done: nextDone} : i)),
        preferences: nextPrefs,
      };
    });
  }

  function setPreference(candidateId: string, value: string) {
    updatePlan(prev => {
      const nextPrefs = {...prev.preferences};
      if (value === 'normal') delete nextPrefs[candidateId];
      else nextPrefs[candidateId] = value as SessionPreference;
      return {...prev, preferences: nextPrefs};
    });
  }

  const traderItems = worldState?.voidTrader?.inventoryItems ?? worldState?.voidTrader?.inventorySample ?? [];
  const allInvasions = worldState?.invasions ?? [];
  const reviewAutoOpen =
    reviewDrawerOpen ||
    Boolean(editingEventId) ||
    (activeWorld?.activeEvents.length ?? 0) > 0 ||
    Object.keys(reviews).length > 0;

  const sectionsById: Record<ConsoleSectionId, ReactNode> = {
    todos: (
      <section
        key="todos"
        className="panel console-todos-card"
        aria-label="每日与每周自动重置待办"
        data-testid="console-reset-todos"
      >
        <div className="console-card-head">
          <div>
            <p className="eyebrow">
              AUTO-RESET CHECKLIST · 日重置 {formatRemaining(getNextUtcDailyResetIso(nowMs), nowMs)} · 周重置{' '}
              {formatRemaining(getNextUtcWeeklyResetIso(nowMs), nowMs)}
            </p>
            <h3>
              每日 / 每周自动待办（已完成 {resetTodoDoneCount} / {resetTodos.length}）
            </h3>
          </div>
          <div className="console-filters">
            {(
              [
                ['all', '全部'],
                ['daily', '每日'],
                ['weekly', '每周'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={todoCadenceFilter === k}
                onClick={() => setTodoCadenceFilter(k)}
              >
                {label}
              </button>
            ))}
            <label className="console-toggle">
              <input
                type="checkbox"
                checked={layoutPrefs.hideCompletedTodos}
                onChange={e =>
                  updateLayout(prev => ({...prev, hideCompletedTodos: e.target.checked}))
                }
                data-testid="hide-completed-todos-toggle"
              />
              <span>隐藏已完成</span>
            </label>
          </div>
        </div>

        {visibleResetTodos.length === 0 ? (
          <p className="microcopy">当前筛选下的每日/每周项目已全部清空，刷新周期到点后会自动恢复。</p>
        ) : (
          <div className="reset-todo-grid">
            {visibleResetTodos.map(item => {
              const checked = isTodoCompleted(todoDoneMap, item);
              return (
                <label
                  key={item.id}
                  className={`reset-todo-row ${checked ? 'done' : ''} ${item.highlight ? 'highlight' : ''}`}
                  data-testid={'reset-todo:' + item.id}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = toggleTodoCompletion(todoDoneMap, item);
                      setTodoDoneMap(next);
                      saveResetTodoState(next);
                    }}
                  />
                  <span>
                    <strong>
                      <em className={`cadence-pill ${item.cadence}`}>
                        {item.cadence === 'daily' ? '日' : '周'}
                      </em>
                      {item.title}
                    </strong>
                    <small>{item.subtitle}</small>
                    <small className="todo-reset-hint">{item.resetHint}</small>
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </section>
    ),
    rotations: (
      <section
        key="rotations"
        className="panel console-rotations-card"
        aria-label="本周轮换与高价值提醒"
        data-testid="console-rotations"
      >
        <div className="console-card-head">
          <div>
            <p className="eyebrow">WEEKLY ROTATIONS · 无尽回廊 × 钢铁商店 × 双科研 × 高价值入侵</p>
            <h3>本周轮换与高价值提醒</h3>
          </div>
          {worldState?.calendar && (
            <span className="ws-badge fresh">
              1999 季节：{worldState.calendar.seasonZh}
            </span>
          )}
        </div>

        {!worldState ? (
          <p className="microcopy">
            点击顶部「同步 WFCD 世界状态」后，这里会自动展示本周普通/钢铁无尽回廊、泰辛钢铁商店、双科研以及蓝/金土豆入侵提醒。
          </p>
        ) : (
          <div className="rotation-grid">
            {highValueInvasions.length > 0 && (
              <article className="rotation-card alert" data-testid="high-value-invasions">
                <small>🔥 高价值入侵警报（土豆 / Forma / 绝版武器部件）</small>
                <ul>
                  {highValueInvasions.map(inv => (
                    <li key={inv.id}>
                      <b>{inv.node}</b>（{inv.attackerFaction} vs {inv.defenderFaction}）：
                      {[...inv.attackerRewards, ...inv.defenderRewards].join(' / ')}
                      {inv.completion !== null ? ` · 进度 ${inv.completion}%` : ''}
                    </li>
                  ))}
                </ul>
              </article>
            )}

            <article className="rotation-card" data-testid="rotation-circuit">
              <small>双衍王境 · 本周无尽回廊（The Circuit）</small>
              {worldState.duviriCircuit ? (
                <>
                  <p>
                    <b>钢铁灵化之源（点击直查留/卖与紫卡）：</b>
                  </p>
                  <div className="chips">
                    {worldState.duviriCircuit.steelPathIncarnons.map(name => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => onOpenWikiQuery?.(name.split('（')[0])}
                      >
                        {name} ⌕
                      </button>
                    ))}
                  </div>
                  <p style={{marginTop: 8}}>
                    <b>普通回廊战甲：</b>
                    {worldState.duviriCircuit.normalWarframes.join(' / ') || '暂无数据'}
                  </p>
                </>
              ) : (
                <p className="microcopy">当前缓存未包含无尽回廊轮换字段，点击重新同步即可拉取最新。</p>
              )}
            </article>

            <article className="rotation-card" data-testid="rotation-steelpath">
              <small>钢铁之路 · 泰辛每周商店 &amp; 每日侵袭</small>
              {worldState.steelPath ? (
                <>
                  <strong>
                    {worldState.steelPath.currentRewardZh} · {worldState.steelPath.cost} 钢铁精华
                  </strong>
                  <p>
                    本周剩余：{formatRemaining(worldState.steelPath.expiry, nowMs)}
                    {worldState.steelPath.incursionsExpiry
                      ? ` · 今日 6 侵袭重置：${formatRemaining(worldState.steelPath.incursionsExpiry, nowMs)}`
                      : ''}
                  </p>
                  {worldState.steelPath.rotation.length > 0 && (
                    <details className="ws-trader-details">
                      <summary>查看泰辛 8 周商店轮换表</summary>
                      <ul>
                        {worldState.steelPath.rotation.map((r, idx) => (
                          <li key={idx}>
                            {r.nameZh}（{r.cost} 精华）
                            {r.nameEn === worldState.steelPath?.currentRewardEn ? ' ← 本周' : ''}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </>
              ) : (
                <p className="microcopy">当前缓存未包含钢铁之路轮换数据，点击重新同步即可刷新。</p>
              )}
            </article>

            <article className="rotation-card" data-testid="rotation-archimedea">
              <small>每周双科研（深层科研 / 时光科研）</small>
              {worldState.archimedeas && worldState.archimedeas.length > 0 ? (
                <div className="archimedea-list">
                  {worldState.archimedeas.map(arc => (
                    <div key={arc.id} className="archimedea-item">
                      <strong>{arc.labelZh}</strong>
                      <span>{formatRemaining(arc.expiry, nowMs)}</span>
                      <p>
                        {arc.missions
                          .map(m => `${m.missionType}${m.deviation ? `（${m.deviation}）` : ''}`)
                          .join(' → ')}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="microcopy">当前缓存未返回本周科研明细（以游戏内解剖圣所/霍瓦尼亚面板为准）。</p>
              )}
            </article>
          </div>
        )}

        <details
          className="console-arbi-drawer"
          open={arbiDrawerOpen || undefined}
          onToggle={e => setArbiDrawerOpen((e.currentTarget as HTMLDetailsElement).open)}
          data-testid="console-arbi-drawer"
        >
          <summary data-testid="console-arbi-summary">
            ⚔ 仲裁未来排期表（按需载入 · 支持 1/3/7 天与任务/派系筛选）
          </summary>
          {arbiDrawerOpen && <ArbitrationPanel db={db} online={online} nowMs={nowMs} />}
        </details>
      </section>
    ),
    worldstate: (
      <section key="worldstate" className="panel console-world-card" aria-label="WFCD 实时世界状态">
        <div className="console-card-head">
          <div>
            <p className="eyebrow">WFCD WORLD STATE · PC 国际服只读缓存</p>
            <h3>世界状态快览</h3>
          </div>
          <span
            className={`ws-badge ${freshness}`}
            data-testid="worldstate-freshness"
          >
            {freshness === 'fresh'
              ? '● 缓存有效'
              : freshness === 'stale'
                ? '▲ 缓存可能已过期'
                : '○ 尚未同步'}
          </span>
        </div>

        <p className="microcopy" data-testid="worldstate-meta">
          {worldState
            ? `上次同步：${formatClock(worldState.meta.fetchedAt)} · 有效期至 ${formatClock(worldState.meta.expiresAt)} · 来源：${/jsdelivr|githubusercontent/i.test(worldState.meta.sourceUrl) ? '定时加速镜像（免代理兜底）' : 'WFCD PC 实时直连'}`
            : '尚未从 WFCD 拉取世界状态。点击右上角「同步 WFCD 世界状态」获取开放世界周期、虚空商人、裂缝、突击与活动摘要。'}
        </p>

        {worldStateError && (
          <p className="warning" role="alert">
            {worldStateError}
          </p>
        )}

        {worldState && activeWorld && (
          <>
            <div className="ws-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={worldTab === 'cycles'}
                onClick={() => setWorldTab('cycles')}
              >
                开放周期 ({worldState.cycles.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={worldTab === 'events'}
                onClick={() => setWorldTab('events')}
              >
                活动与商人 ({activeWorld.activeEvents.length + (worldState.voidTrader?.active ? 1 : 0)})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={worldTab === 'missions'}
                onClick={() => setWorldTab('missions')}
              >
                突击/猎杀/裂缝
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={worldTab === 'invasions'}
                onClick={() => setWorldTab('invasions')}
              >
                阵营入侵 ({allInvasions.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={worldTab === 'news'}
                onClick={() => setWorldTab('news')}
              >
                官方公告 ({worldState.news.length})
              </button>
            </div>

            {worldTab === 'cycles' && (
              <div className="ws-cycle-grid">
                {worldState.cycles.map(cycle => {
                  const expired = isExpired(cycle.expiry, nowMs);
                  return (
                    <article key={cycle.id} className={`ws-mini-card ${expired ? 'expired' : ''}`}>
                      <small>{cycle.titleZh}</small>
                      <strong>{cycle.stateLabel}</strong>
                      <span>{formatRemaining(cycle.expiry, nowMs)}</span>
                    </article>
                  );
                })}
                {worldState.voidTrader && (
                  <article className="ws-mini-card trader">
                    <small>{worldState.voidTrader.character}</small>
                    <strong>{worldState.voidTrader.active ? '已在中继站' : '尚未到达'}</strong>
                    <span>
                      {worldState.voidTrader.active
                        ? `${worldState.voidTrader.location} · ${formatRemaining(worldState.voidTrader.expiry, nowMs)}`
                        : `预计到达：${formatRemaining(worldState.voidTrader.activation, nowMs)}`}
                    </span>
                  </article>
                )}
              </div>
            )}

            {worldTab === 'events' && (
              <div className="ws-list">
                {activeWorld.expiredEventsCount > 0 && (
                  <p className="microcopy warning" data-testid="expired-events-notice">
                    已自动隐藏 {activeWorld.expiredEventsCount} 条已过截止时间的旧缓存活动，不作为进行中活动展示。
                  </p>
                )}
                {worldState.voidTrader && (
                  <article className="ws-item">
                    <h4>
                      {worldState.voidTrader.character} · {worldState.voidTrader.active ? '正在售卖' : '倒计时中'}
                    </h4>
                    <p>
                      位置：{worldState.voidTrader.location} ·{' '}
                      {worldState.voidTrader.active
                        ? formatRemaining(worldState.voidTrader.expiry, nowMs)
                        : `到达：${formatRemaining(worldState.voidTrader.activation, nowMs)}`}
                    </p>
                    {traderItems.length > 0 && (
                      <details className="ws-trader-details">
                        <summary>
                          查看在售清单（共 {worldState.voidTrader.inventoryCount} 项，已载入 {traderItems.length} 项）
                        </summary>
                        <ul>
                          {traderItems.map((i, idx) => (
                            <li key={idx}>
                              {i.item}
                              {i.ducats !== null ? ` · ${i.ducats} 杜卡德` : ''}
                              {i.credits !== null ? ` + ${i.credits.toLocaleString()} 星币` : ''}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </article>
                )}
                {activeWorld.activeEvents.length === 0 ? (
                  <p className="microcopy">当前缓存内没有未过期的限时活动摘要。</p>
                ) : (
                  activeWorld.activeEvents.map(ev => {
                    const review = reviews[ev.id];
                    return (
                      <article key={ev.id} className="ws-item" data-testid={'ws-event:' + ev.id}>
                        <h4>{ev.title}</h4>
                        <p>
                          {ev.node ? `地点：${ev.node} · ` : ''}
                          {ev.progressPercent !== null ? `进度：${ev.progressPercent}% · ` : ''}
                          {formatRemaining(ev.expiry, nowMs)}
                        </p>
                        {ev.rewardSummary.length > 0 && (
                          <small>API 摘要奖励：{ev.rewardSummary.join('、')}</small>
                        )}
                        {review ? (
                          <small className="ws-verified-line">
                            已人工核实：{RECOMMENDATION_LABELS[review.recommendation]} · {CREDIBILITY_LABELS[review.credibility]}
                          </small>
                        ) : (
                          <small>可信度：官方实时 API 摘要（任务步骤与兑换优先级请对照官方公告核实）</small>
                        )}
                        <div className="ws-item-actions">
                          <button type="button" onClick={() => jumpToReviewEditor(ev.id)}>
                            {review ? '✎ 编辑活动评估' : '＋ 核实并录入细则'}
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            )}

            {worldTab === 'missions' && (
              <div className="ws-list">
                {activeWorld.archonActive ? (
                  <article className="ws-item">
                    <h4>执刑官猎杀 · {activeWorld.archonActive.boss}</h4>
                    <p>
                      {activeWorld.archonActive.faction} · {formatRemaining(activeWorld.archonActive.expiry, nowMs)}
                    </p>
                    <small>
                      {activeWorld.archonActive.missions.map(m => `${m.type}（${m.node}）`).join(' → ')}
                    </small>
                  </article>
                ) : (
                  <p className="microcopy">当前无未过期的执刑官猎杀缓存。</p>
                )}
                {activeWorld.sortieActive ? (
                  <article className="ws-item">
                    <h4>每日突击 · {activeWorld.sortieActive.boss}</h4>
                    <p>
                      {activeWorld.sortieActive.faction} · {formatRemaining(activeWorld.sortieActive.expiry, nowMs)}
                    </p>
                    <small>
                      {activeWorld.sortieActive.variants
                        .map(v => `${v.missionType} · ${v.modifier}（${v.node}）`)
                        .join(' → ')}
                    </small>
                  </article>
                ) : (
                  <p className="microcopy">当前无未过期的突击缓存。</p>
                )}
                <article className="ws-item">
                  <h4>
                    虚空裂缝 · 共 {worldState.fissures.totalActive} 个（普通 {worldState.fissures.normalCount} / 钢铁之路{' '}
                    {worldState.fissures.steelPathCount}）
                  </h4>
                  <div className="ws-fissure-filters">
                    {(
                      [
                        ['all', '全部'],
                        ['steel', '仅钢铁之路'],
                        ['normal', '仅普通'],
                        ['omnia', '仅全能'],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={fissureFilter === k}
                        onClick={() => setFissureFilter(k)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="chips">
                    {filteredFissures.length === 0 ? (
                      <small>当前筛选下暂无未过期的虚空裂缝。</small>
                    ) : (
                      filteredFissures.slice(0, 12).map(f => (
                        <span key={f.id}>
                          {f.tierZh} {f.missionType}
                          {f.isHard ? ' [钢铁]' : ''} · {f.enemy}
                          <b>{formatRemaining(f.expiry, nowMs)}</b>
                        </span>
                      ))
                    )}
                  </div>
                </article>
              </div>
            )}

            {worldTab === 'invasions' && (
              <div className="ws-list">
                {allInvasions.length === 0 ? (
                  <p className="microcopy">当前缓存内暂无进行中的阵营入侵。</p>
                ) : (
                  allInvasions.map(inv => (
                    <article key={inv.id} className={`ws-item ${inv.highValue ? 'high-value' : ''}`}>
                      <h4>
                        {inv.highValue ? '🔥 ' : ''}
                        {inv.node} · {inv.desc}
                      </h4>
                      <p>
                        攻方（{inv.attackerFaction}）：{inv.attackerRewards.join('、') || '无奖励'} ｜ 守方（
                        {inv.defenderFaction}）：{inv.defenderRewards.join('、') || '无奖励'}
                      </p>
                      {inv.completion !== null && <small>当前战局进度：{inv.completion}%</small>}
                    </article>
                  ))
                )}
              </div>
            )}

            {worldTab === 'news' && (
              <div className="ws-list">
                {worldState.news.length === 0 ? (
                  <p className="microcopy">当前缓存内暂无官方公告链接。</p>
                ) : (
                  worldState.news.map(item => (
                    <article key={item.id} className="ws-item">
                      <a href={item.link} target="_blank" rel="noreferrer">
                        {item.title} ↗
                      </a>
                      <small>{formatClock(item.date)}</small>
                    </article>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </section>
    ),
    candidates: (
      <section key="candidates" className="panel console-pool" aria-label="行动候选池">
        <div className="console-card-head">
          <div>
            <p className="eyebrow">CANDIDATE POOL · 自选速查目标 × 实时窗口</p>
            <h3>候选行动池（{visibleCandidates.length} 条）</h3>
          </div>
          <div className="console-filters">
            <button
              type="button"
              aria-pressed={filterKind === 'all'}
              onClick={() => setFilterKind('all')}
            >
              全部
            </button>
            <button
              type="button"
              aria-pressed={filterKind === 'profile'}
              onClick={() => setFilterKind('profile')}
            >
              仅个人目标
            </button>
            <button
              type="button"
              aria-pressed={filterKind === 'worldstate'}
              onClick={() => setFilterKind('worldstate')}
            >
              仅世界状态
            </button>
            <label className="console-toggle">
              <input
                type="checkbox"
                checked={showSkipped}
                onChange={e => setShowSkipped(e.target.checked)}
              />
              <span>显示“不想刷”</span>
            </label>
          </div>
        </div>

        {!profile && (
          <div className="guide-notice">
            <p>
              当前尚未创建个人档案；你可以直接使用上方的实时世界状态与「全能速查」，也可以一键创建本地档案记录段位与科技树。
            </p>
            <div className="actions">
              <button type="button" className="primary" onClick={() => onCreateProfile(true)}>
                使用 MR12 模板创建档案
              </button>
              <button type="button" onClick={() => onNavigate({page: 'backup'})}>
                导入旧存档
              </button>
            </div>
          </div>
        )}

        {visibleCandidates.length === 0 ? (
          <p className="empty">
            当前筛选条件下暂无候选行动。可点击上方「同步 WFCD 世界状态」，或去「全能速查」搜任意战甲/武器/材料加入行动台。
          </p>
        ) : (
          <div className="console-candidate-grid">
            {visibleCandidates.map(candidate => {
              const savedPref = plan.preferences[candidate.id] as SessionPreference | undefined;
              const pref: SessionPreference | 'normal' = savedPref ?? 'normal';
              const inBucket = bucketIds.has(candidate.id);
              return (
                <article
                  key={candidate.id}
                  className={`console-candidate-card pref-${pref}`}
                  data-testid={'candidate:' + candidate.id}
                >
                  <div className="candidate-tags">
                    <span className={`tag-elig ${candidate.eligibility}`}>
                      {ELIGIBILITY_LABELS[candidate.eligibility]}
                    </span>
                    <span className="tag-cred">{candidate.credibilityLabel}</span>
                    {candidate.focused && <span className="tag-focus">已关注 / 必拿</span>}
                    {pref !== 'normal' && <span className="tag-pref">{PREF_LABELS[pref]}</span>}
                  </div>

                  <h4>
                    {candidate.pinnedId && onOpenWiki ? (
                      <button
                        type="button"
                        onClick={() => onOpenWiki(pinnedTargets.find(t => t.id === candidate.pinnedId))}
                      >
                        {candidate.title} · 全能速查 ↗
                      </button>
                    ) : (
                      candidate.title
                    )}
                  </h4>
                  <p className="candidate-where">
                    <b>在哪里：</b>
                    {candidate.where}
                  </p>
                  <p>
                    <b>现在做什么：</b>
                    {candidate.whatNext}
                  </p>
                  <p>
                    <b>为什么：</b>
                    {candidate.why}
                  </p>
                  <p className="microcopy">参加前提：{candidate.eligibilityNote}</p>

                  {candidate.unknowns.length > 0 && (
                    <details className="candidate-unknowns">
                      <summary>核对提示（{candidate.unknowns.length}）</summary>
                      <ul>
                        {candidate.unknowns.map((u, i) => (
                          <li key={i}>{u}</li>
                        ))}
                      </ul>
                    </details>
                  )}

                  <div className="candidate-actions">
                    <button
                      type="button"
                      className={inBucket ? '' : 'primary'}
                      onClick={() =>
                        inBucket ? removeFromBucket(candidate.id) : addToBucket(candidate)
                      }
                    >
                      {inBucket ? '✓ 已在今日清单' : '＋ 加入今日清单'}
                    </button>

                    <select
                      aria-label={`标记 ${candidate.title} 偏好`}
                      value={pref}
                      onChange={e => setPreference(candidate.id, e.target.value)}
                    >
                      <option value="normal">普通排序</option>
                      <option value="priority">优先做</option>
                      <option value="deferred">暂时不做</option>
                      <option value="done_today">今日已完成</option>
                      <option value="skip">不想刷（隐藏）</option>
                    </select>

                    {candidate.eventId && (
                      <button
                        type="button"
                        onClick={() => jumpToReviewEditor(candidate.eventId!)}
                      >
                        {candidate.reviewRecord ? '编辑活动评估' : '核实并录入细则'}
                      </button>
                    )}

                    {candidate.pinnedId && onRemovePinnedTarget && (
                      <button
                        type="button"
                        onClick={() => onRemovePinnedTarget(candidate.pinnedId!)}
                      >
                        移除自选
                      </button>
                    )}

                    {candidate.externalUrl && (
                      <a
                        className="candidate-ext-link"
                        href={candidate.externalUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        官方原文 ↗
                      </a>
                    )}

                    {candidate.navTarget && (
                      <button
                        type="button"
                        onClick={() => onNavigate(candidate.navTarget!)}
                      >
                        打开详情 ↗
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    ),
  };

  return (
    <section className="console-page" aria-label="行动台与世界状态">
      <header className="section-heading">
        <div>
          <p className="eyebrow">TODAY CONSOLE · 周常轮换 × 自动待办 × 实时世界状态</p>
          <h2>今日行动台</h2>
          <p>
            一屏看清这轮有什么（无尽回廊/钢铁周货/双科研/土豆入侵/裂隙）以及今天、本周还有啥没清；数据仅存本机，不碰游戏账号。
          </p>
        </div>
        <div className="console-sync-actions">
          {profile && onBumpMasteryRank && (
            <button
              type="button"
              disabled={busy}
              onClick={onBumpMasteryRank}
              data-testid="quick-mr-bump"
            >
              MR{profile.masteryRank ?? '?'} · ＋1 涨段位
            </button>
          )}
          {onOpenWiki && (
            <button type="button" onClick={() => onOpenWiki()} data-testid="console-open-wiki">
              ⌕ 全能速查
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowLayoutEditor(v => !v)}
            data-testid="console-layout-toggle"
          >
            {showLayoutEditor ? '完成排序' : '⚙ 自定义板块'}
          </button>
          <button
            className="primary"
            disabled={worldStateLoading || !online}
            onClick={onSyncWorldState}
            data-testid="sync-worldstate-btn"
          >
            {worldStateLoading ? '正在同步世界状态…' : online ? '↻ 同步 WFCD 世界状态' : '当前离线（使用本地缓存）'}
          </button>
        </div>
      </header>

      {/* 自定义行动台板块顺序与显隐 */}
      {showLayoutEditor && (
        <section className="panel console-layout-editor" data-testid="console-layout-editor">
          <div className="console-card-head">
            <div>
              <strong>自定义行动台板块顺序与显示</strong>
              <small className="riven-vision-sub">设置仅保存于当前设备浏览器，随时可恢复默认。</small>
            </div>
            <button
              type="button"
              onClick={() => updateLayout(() => defaultConsoleLayout())}
              data-testid="console-layout-reset"
            >
              恢复默认布局
            </button>
          </div>
          <div className="layout-editor-list">
            {layoutPrefs.order.map((sectionId, idx) => {
              const hidden = layoutPrefs.hidden.includes(sectionId);
              return (
                <div key={sectionId} className={`layout-editor-row ${hidden ? 'is-hidden' : ''}`}>
                  <span>{CONSOLE_SECTION_LABELS[sectionId]}</span>
                  <div className="layout-editor-ops">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(sectionId, -1)}
                      data-testid={`layout-up:${sectionId}`}
                    >
                      ↑ 上移
                    </button>
                    <button
                      type="button"
                      disabled={idx === layoutPrefs.order.length - 1}
                      onClick={() => moveSection(sectionId, 1)}
                      data-testid={`layout-down:${sectionId}`}
                    >
                      ↓ 下移
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSectionHidden(sectionId)}
                      data-testid={`layout-hide:${sectionId}`}
                    >
                      {hidden ? '显示' : '隐藏'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 今日待刷清单（仅在加入条目后显示，清爽无时间盒） */}
      {plan.items.length > 0 && (
        <section className="panel console-today-list" aria-label="今日待刷清单" data-testid="console-today-list">
          <div className="console-card-head">
            <div>
              <p className="eyebrow">TODAY CHECKLIST · {plan.dateKey}</p>
              <h3>
                今日待刷清单（已完成 {completedCount} / {plan.items.length}）
              </h3>
            </div>
            <button
              type="button"
              onClick={() => updatePlan(prev => ({...prev, items: []}))}
            >
              清空清单
            </button>
          </div>
          <div className="console-bucket-list">
            {plan.items.map(item => {
              const candidate = candidateById.get(item.candidateId);
              return (
                <article
                  key={item.candidateId}
                  className={`console-bucket-row ${item.done ? 'done' : ''}`}
                  data-testid={'bucket:' + item.candidateId}
                >
                  <label className="console-bucket-check">
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={() => toggleBucketDone(item.candidateId)}
                    />
                    <span>
                      <strong>{candidate?.title ?? `已移除或过期的条目（${item.candidateId}）`}</strong>
                      <small>{candidate?.where ?? '该条目可能已不在当前周期或档案中'}</small>
                    </span>
                  </label>
                  <div className="console-bucket-controls">
                    {candidate?.pinnedId && onOpenWiki && (
                      <button type="button" onClick={() => onOpenWiki(pinnedTargets.find(t => t.id === candidate.pinnedId))}>
                        全能速查 ↗
                      </button>
                    )}
                    {candidate?.navTarget && (
                      <button
                        type="button"
                        onClick={() => onNavigate(candidate.navTarget!)}
                      >
                        前往
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeFromBucket(item.candidateId)}
                    >
                      移出
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 按用户自定义顺序渲染未隐藏的核心板块 */}
      {layoutPrefs.order
        .filter(id => !layoutPrefs.hidden.includes(id))
        .map(id => sectionsById[id])}

      {/* 官方活动人工核实与奖励兑换评估（无活跃活动/评估时默认折叠，保持行动台清爽） */}
      <details
        className="console-review-drawer"
        open={reviewAutoOpen || undefined}
        onToggle={e => setReviewDrawerOpen((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary>
          官方活动人工核实与奖励优先级记录（已存 {Object.keys(reviews).length} 条）
        </summary>
        <ActivityReviewPanel
          key={editingEventId ?? 'idle'}
          activeEvents={activeWorld?.activeEvents ?? []}
          reviews={reviews}
          editingEventId={editingEventId}
          onStartEdit={setEditingEventId}
          onSave={handleSaveReview}
          onDelete={handleDeleteReview}
        />
      </details>
    </section>
  );
}
