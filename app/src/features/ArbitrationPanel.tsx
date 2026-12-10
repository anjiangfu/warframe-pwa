import {useEffect,useMemo,useState} from 'react';
import {
  filterArbitrationSlots,
  getArbitrationRange,
  resolveArbitration,
  type ArbitrationFactionFilter,
  type ArbitrationMissionFilter,
  type ArbitrationScheduleSnapshot,
} from '../domain/arbitration';
import {formatRemaining} from '../domain/worldstate';
import type {PlannerDB} from '../storage/db';
import {fetchAndCacheArbitration,loadArbitrationCache} from '../storage/arbitration-cache';

interface Props {
  db?: PlannerDB;
  online: boolean;
  nowMs: number;
}

const MISSION_FILTERS: Array<[ArbitrationMissionFilter, string]> = [
  ['all', '全部任务'],
  ['farm', '🔥 常见高效图'],
  ['defense', '防御'],
  ['survival', '生存'],
  ['interception', '拦截'],
  ['excavation', '挖掘'],
  ['disruption', '中断'],
];

const FACTION_FILTERS: Array<[ArbitrationFactionFilter, string]> = [
  ['all', '全部派系'],
  ['infested', 'Infested'],
  ['grineer', 'Grineer'],
  ['corpus', 'Corpus'],
  ['orokin', 'Orokin'],
];

function formatSlotTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function ArbitrationPanel({db, online, nowMs}: Props) {
  const [schedule, setSchedule] = useState<ArbitrationScheduleSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rangeDays, setRangeDays] = useState<1 | 3 | 7>(1);
  const [missionFilter, setMissionFilter] = useState<ArbitrationMissionFilter>('all');
  const [factionFilter, setFactionFilter] = useState<ArbitrationFactionFilter>('all');

  useEffect(() => {
    let active = true;
    void loadArbitrationCache(db).then(cached => {
      if (active && cached) setSchedule(cached);
    });
    return () => {
      active = false;
    };
  }, [db]);

  async function handleSync(forceRefresh = false) {
    setLoading(true);
    setError('');
    try {
      const {snapshot} = await fetchAndCacheArbitration(db, {forceRefresh});
      setSchedule(snapshot);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  const currentSummary = useMemo(
    () => resolveArbitration(schedule, nowMs, 2),
    [schedule, nowMs],
  );

  const filteredSlots = useMemo(() => {
    if (!schedule) return [];
    const endMs = nowMs + rangeDays * 24 * 60 * 60 * 1000;
    const raw = getArbitrationRange(schedule, nowMs, endMs, nowMs);
    return filterArbitrationSlots(raw, missionFilter, factionFilter).slice(0, 60);
  }, [schedule, nowMs, rangeDays, missionFilter, factionFilter]);

  return (
    <div className="arbi-panel" data-testid="arbi-panel">
      <div className="console-card-head">
        <div>
          <strong>仲裁未来排期表（按需缓存未来 30 天 · 仅约 25KB）</strong>
          <small className="riven-vision-sub">
            来源：Warframe Nexus（MIT）静态推算排期表；若官方热修调整轮换，请以游戏内实际仲裁为准。
          </small>
        </div>
        <button
          type="button"
          className="primary"
          disabled={loading || (!online && !schedule)}
          onClick={() => void handleSync(Boolean(schedule))}
          data-testid="arbi-load-btn"
        >
          {loading ? '正在载入排期…' : schedule ? '↻ 刷新仲裁排期' : '↓ 载入仲裁未来排期'}
        </button>
      </div>

      {error && <p className="warning" role="alert">{error}</p>}

      {!schedule ? (
        <p className="microcopy">
          尚未载入仲裁排期。点击右上角「载入仲裁未来排期」后，可按 1/3/7 天和任务/派系筛选未来好图，支持离线查看。
        </p>
      ) : (
        <>
          {currentSummary && (
            <div className="ws-cycle-grid" data-testid="arbi-current-cards">
              <article className="ws-mini-card trader">
                <small>当前仲裁（进行中）</small>
                <strong>
                  {currentSummary.current ? currentSummary.current.nodeName : '当前时间点无排期'}
                </strong>
                <span>
                  {currentSummary.current
                    ? `${currentSummary.current.missionTypeZh} · ${currentSummary.current.factionZh} · ${formatRemaining(currentSummary.current.expiry, nowMs)}`
                    : '可点击刷新排期'}
                </span>
              </article>
              <article className="ws-mini-card">
                <small>下一轮仲裁</small>
                <strong>
                  {currentSummary.next ? currentSummary.next.nodeName : '暂无下一轮数据'}
                </strong>
                <span>
                  {currentSummary.next
                    ? `${currentSummary.next.missionTypeZh} · ${currentSummary.next.factionZh} · ${formatSlotTime(currentSummary.next.activation)} 开始`
                    : '—'}
                </span>
              </article>
            </div>
          )}

          <div className="arbi-filters">
            <div className="ws-fissure-filters" role="group" aria-label="排期时间范围">
              {([1, 3, 7] as const).map(d => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={rangeDays === d}
                  onClick={() => setRangeDays(d)}
                  data-testid={`arbi-range-${d}d`}
                >
                  未来 {d === 1 ? '24 小时' : `${d} 天`}
                </button>
              ))}
            </div>

            <div className="ws-fissure-filters" role="group" aria-label="任务类型筛选">
              {MISSION_FILTERS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={missionFilter === id}
                  onClick={() => setMissionFilter(id)}
                  data-testid={`arbi-mission-${id}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="ws-fissure-filters" role="group" aria-label="敌方派系筛选">
              {FACTION_FILTERS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={factionFilter === id}
                  onClick={() => setFactionFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredSlots.length === 0 ? (
            <p className="microcopy">当前筛选条件在未来 {rangeDays} 天内暂无匹配仲裁场次，可放宽范围至 3 天或 7 天。</p>
          ) : (
            <div className="arbi-slot-list" data-testid="arbi-slot-list">
              {filteredSlots.map(slot => (
                <div
                  key={`${slot.activation}:${slot.nodeKey}`}
                  className={`arbi-slot-row ${slot.status === 'current' ? 'is-current' : ''} ${slot.isFarmFriendly ? 'is-farm' : ''}`}
                >
                  <time>{formatSlotTime(slot.activation)}</time>
                  <strong>{slot.nodeName}</strong>
                  <span>{slot.missionTypeZh}</span>
                  <small>{slot.factionZh}</small>
                  {slot.isFarmFriendly && <em className="cadence-pill weekly">高效参考</em>}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
