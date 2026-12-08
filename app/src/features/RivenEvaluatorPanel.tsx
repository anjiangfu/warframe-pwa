import {useEffect,useMemo,useState} from 'react';
import {
  RIVEN_STATS,
  evaluateRivenRoll,
  findRivenMarketByWeapon,
  type RivenMarketSnapshot,
  type RivenWeaponKind,
} from '../domain/riven-evaluator';
import type {PlannerDB} from '../storage/db';
import {
  fetchAndCacheRivenMarket,
  loadRivenMarketCache,
} from '../storage/riven-market-cache';

export interface RivenPrefill {
  weaponName: string;
  weaponKind: RivenWeaponKind;
  disposition: number | null;
}

interface Props {
  db?: PlannerDB;
  online: boolean;
  prefill?: RivenPrefill | null;
  onLookupWeapon?: (query: string) => void;
}

export function RivenEvaluatorPanel({db, online, prefill, onLookupWeapon}: Props) {
  const [weaponName, setWeaponName] = useState(prefill?.weaponName ?? 'Torid');
  const [weaponKind, setWeaponKind] = useState<RivenWeaponKind>(prefill?.weaponKind ?? 'gun');
  const [disposition, setDisposition] = useState<number | null>(prefill?.disposition ?? null);
  const [positiveIds, setPositiveIds] = useState<string[]>(['multishot', 'crit_chance', 'crit_damage']);
  const [negativeId, setNegativeId] = useState<string | null>('zoom');

  const [market, setMarket] = useState<RivenMarketSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');

  useEffect(() => {
    let active = true;
    void loadRivenMarketCache(db).then(saved => {
      if (active && saved) setMarket(saved);
    });
    return () => {
      active = false;
    };
  }, [db]);

  const availableStats = useMemo(
    () => RIVEN_STATS.filter(s => s.kind === 'both' || s.kind === weaponKind),
    [weaponKind],
  );

  const matchedMarket = useMemo(
    () => findRivenMarketByWeapon(market, weaponName),
    [market, weaponName],
  );

  const suggestions = useMemo(() => {
    if (!market) return [];
    const q = weaponName.trim().toLowerCase();
    if (!q || matchedMarket?.weaponName.toLowerCase() === q) return [];
    return Object.values(market.weapons)
      .filter(w => w.weaponName.toLowerCase().includes(q))
      .slice(0, 8);
  }, [market, weaponName, matchedMarket]);

  const evaluation = useMemo(
    () =>
      evaluateRivenRoll({
        weaponName: matchedMarket?.weaponName ?? weaponName,
        weaponKind,
        positiveIds,
        negativeId,
        disposition,
        market: matchedMarket,
      }),
    [matchedMarket, weaponName, weaponKind, positiveIds, negativeId, disposition],
  );

  async function syncMarket(forceRefresh = false) {
    setLoading(true);
    setError('');
    try {
      const {snapshot, fromCache, staleFallback} = await fetchAndCacheRivenMarket(db, {
        forceRefresh,
      });
      setMarket(snapshot);
      if (staleFallback) {
        setStatusNote('当前离线或网络波动，已保留本地历史 DE 紫卡成交统计。');
      } else if (fromCache) {
        setStatusNote(`已载入本地缓存（收录 ${snapshot.totalWeapons} 把武器官方周成交数据）。`);
      } else {
        setStatusNote(`已同步 DE 官方最新 PC 每周紫卡成交统计（共 ${snapshot.totalWeapons} 把武器）。`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  function switchKind(nextKind: RivenWeaponKind) {
    setWeaponKind(nextKind);
    const allowed = new Set(
      RIVEN_STATS.filter(s => s.kind === 'both' || s.kind === nextKind).map(s => s.id),
    );
    setPositiveIds(prev => prev.filter(id => allowed.has(id)));
    setNegativeId(prev => (prev && allowed.has(prev) ? prev : null));
  }

  function togglePositive(id: string) {
    setPositiveIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
    if (negativeId === id) setNegativeId(null);
  }

  return (
    <section className="panel riven-panel" aria-label="紫卡鉴别系统" data-testid="riven-panel">
      <div className="console-card-head">
        <div>
          <p className="eyebrow">RIVEN EVALUATOR · DE 官方周成交行情 × 词条方向鉴别</p>
          <h3>紫卡鉴别系统</h3>
          <p className="microcopy">
            结合 DE 官方 PC 每周真实成交统计（未洗/已洗区间）、词条核心度与无伤负判定，快速给出留/洗/出方向，并一键带词条跳 Warframe.Market 比价。不虚构精确一口价。
          </p>
        </div>
        <button
          type="button"
          className="primary"
          disabled={loading || !online}
          onClick={() => void syncMarket(true)}
          data-testid="sync-riven-market-btn"
        >
          {loading ? '同步行情中…' : market ? '↻ 刷新 DE 官方紫卡行情' : '↻ 同步 DE 官方紫卡行情'}
        </button>
      </div>

      {statusNote && <p className="microcopy" data-testid="riven-market-status">{statusNote}</p>}
      {error && <p className="warning" role="alert">{error}</p>}

      <div className="riven-form-grid">
        <label>
          武器名称（英文名可直接匹配 DE 官方周成交与 WM 拍卖）
          <input
            type="text"
            value={weaponName}
            placeholder="例如：Torid、Burston、Dual Toxocyst、Glaive"
            onChange={e => setWeaponName(e.target.value)}
            data-testid="riven-weapon-input"
          />
        </label>

        <label>
          武器大类
          <select
            aria-label="紫卡武器大类"
            value={weaponKind}
            onChange={e => switchKind(e.target.value as RivenWeaponKind)}
            data-testid="riven-kind-select"
          >
            <option value="gun">枪械（主武器 / 副武器 / 弓 / 霰弹）</option>
            <option value="melee">近战武器（Melee）</option>
          </select>
        </label>

        <label>
          紫卡倾向星级（选填，从全能速查跳入会自动带入）
          <select
            aria-label="紫卡倾向星级"
            value={disposition === null ? '' : String(disposition)}
            onChange={e => setDisposition(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">未填写</option>
            <option value="5">5 / 5 星（极高倾向）</option>
            <option value="4">4 / 5 星（高倾向）</option>
            <option value="3">3 / 5 星（中等倾向）</option>
            <option value="2">2 / 5 星（偏低倾向）</option>
            <option value="1">1 / 5 星（最低倾向）</option>
          </select>
        </label>
      </div>

      {suggestions.length > 0 && (
        <div className="chips riven-suggestions">
          {suggestions.map(w => (
            <button
              key={w.weaponName}
              type="button"
              onClick={() => setWeaponName(w.weaponName)}
            >
              {w.weaponName}（中位 {w.unrolled?.median ?? w.rolled?.median ?? '?'}p）
            </button>
          ))}
        </div>
      )}

      <div className="riven-stat-picker">
        <div className="console-card-head">
          <h4>选择正词条（已选 {positiveIds.length} / 3，至少选 2 条）</h4>
          <button type="button" onClick={() => setPositiveIds([])}>
            清空正词条
          </button>
        </div>
        <div className="chips riven-stat-chips">
          {availableStats.map(stat => {
            const active = positiveIds.includes(stat.id);
            return (
              <button
                key={stat.id}
                type="button"
                aria-pressed={active}
                disabled={!active && positiveIds.length >= 3}
                onClick={() => togglePositive(stat.id)}
                data-testid={'riven-pos:' + stat.id}
              >
                [{stat.positiveTier}] {stat.labelZh}
              </button>
            );
          })}
        </div>

        <label className="riven-neg-select">
          选择负词条（选填，无伤负可大幅拉高正词条数值上限）
          <select
            aria-label="紫卡负词条"
            value={negativeId ?? ''}
            onChange={e => setNegativeId(e.target.value || null)}
            data-testid="riven-neg-select"
          >
            <option value="">无负词条（2+0 / 3+0）</option>
            {availableStats
              .filter(s => !positiveIds.includes(s.id))
              .map(s => (
                <option key={s.id} value={s.id}>
                  {s.negativeImpact === 'harmless'
                    ? '🟢 [无伤负] '
                    : s.negativeImpact === 'mild'
                      ? '🟡 [轻微] '
                      : s.negativeImpact === 'harmful'
                        ? '🟠 [较伤] '
                        : '🔴 [毁卡] '}
                  {s.labelZh}
                </option>
              ))}
          </select>
        </label>
      </div>

      {/* 鉴别结论卡片 */}
      <article className={`riven-result-card grade-${evaluation.grade}`} data-testid="riven-result-card">
        <div className="console-card-head">
          <div>
            <span className={`riven-grade-badge grade-${evaluation.grade}`} data-testid="riven-grade">
              {evaluation.gradeLabel}
            </span>
            <h4>
              {matchedMarket?.weaponName ?? (weaponName.trim() || '未命名武器')} · 鉴别参考
            </h4>
          </div>
          <div className="wiki-detail-actions">
            <a
              className="riven-wm-link"
              href={evaluation.wmUrl}
              target="_blank"
              rel="noreferrer"
              data-testid="riven-wm-link"
            >
              去 Warframe.Market 查同词条实时价 ↗
            </a>
            {onLookupWeapon && weaponName.trim() && (
              <button type="button" onClick={() => onLookupWeapon(weaponName.trim())}>
                查武器获取与留/卖 ⌕
              </button>
            )}
          </div>
        </div>

        <p className="riven-summary">{evaluation.summary}</p>

        <div className="riven-detail-box">
          <p data-testid="riven-market-note">
            <b>DE 官方周成交参考：</b>
            {evaluation.marketNote}
          </p>
          <p>
            <b>紫卡倾向参考：</b>
            {evaluation.dispositionNote}
          </p>
          <p data-testid="riven-neg-note">
            <b>负词条评判：</b>
            {evaluation.negativeNote}
          </p>
          {evaluation.positiveNotes.length > 0 && (
            <ul>
              {evaluation.positiveNotes.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      </article>
    </section>
  );
}
