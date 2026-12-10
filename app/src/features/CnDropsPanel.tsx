import {useEffect,useMemo,useState} from 'react';
import {
  CN_DROP_CATEGORY_LABELS,
  searchCnDrops,
  translateRarityZh,
  type CnDropCategoryFilter,
  type CnDropsSnapshot,
} from '../domain/cn-drops';
import type {PlannerDB} from '../storage/db';
import {
  clearCnDropsCache,
  fetchAndCacheCnDrops,
  loadCnDropsCache,
} from '../storage/cn-drops-cache';

interface Props {
  db?: PlannerDB;
  online: boolean;
  initialQuery?: string;
}

const SAMPLE_QUERIES = ['阿耶精华', '奥罗金电池', 'Forma', '咬碎', '永恒烈焰', '席尔火枪'];

export function CnDropsPanel({db, online, initialQuery = ''}: Props) {
  const [snapshot, setSnapshot] = useState<CnDropsSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<CnDropCategoryFilter>('all');

  useEffect(() => {
    if (initialQuery) setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    let active = true;
    void loadCnDropsCache(db).then(cached => {
      if (active && cached) setSnapshot(cached);
    });
    return () => {
      active = false;
    };
  }, [db]);

  async function handleDownload(forceRefresh = false) {
    setLoading(true);
    setError('');
    setStatusNote('');
    try {
      const {snapshot: next, fromCache, staleFallback} = await fetchAndCacheCnDrops(db, {
        forceRefresh,
      });
      setSnapshot(next);
      if (staleFallback) {
        setStatusNote('当前网络异常，已继续使用本机已缓存的全中文掉落库。');
      } else if (fromCache) {
        setStatusNote(`已载入本机缓存（${next.totalItems.toLocaleString()} 件物品 / ${next.totalRecords.toLocaleString()} 条官方掉率）。`);
      } else {
        setStatusNote(`下载完成并已缓存至本机离线可用（${next.totalItems.toLocaleString()} 件物品 / ${next.totalRecords.toLocaleString()} 条官方掉率）。`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleClear() {
    await clearCnDropsCache(db);
    setSnapshot(null);
    setStatusNote('已清除本机中文掉落库缓存，不占用存储空间。');
  }

  const results = useMemo(
    () => searchCnDrops(snapshot, query, category, 25),
    [snapshot, query, category],
  );

  return (
    <section className="panel cn-drops-panel" aria-label="官方全中文掉落表" data-testid="cn-drops-panel">
      <div className="console-card-head">
        <div>
          <p className="eyebrow">OFFICIAL DROP TABLE · 按需缓存 · 离线秒搜 · 零安装包膨胀</p>
          <h3>官方全中文掉落表</h3>
          <p className="microcopy">
            数据源自 Digital Extremes 官方掉落表（经 Warframe Nexus MIT 本地化为游戏内中文译名），仅在你点击下载后缓存到本机 IndexedDB，不打包进应用体积。
          </p>
        </div>
        <div className="wiki-detail-actions">
          <button
            type="button"
            className="primary"
            disabled={loading || (!online && !snapshot)}
            onClick={() => void handleDownload(Boolean(snapshot))}
            data-testid="cn-drops-download-btn"
          >
            {loading
              ? '正在下载中文掉落库…'
              : snapshot
                ? '↻ 刷新本机掉落库'
                : '↓ 下载官方全中文掉落库（约 1MB 压缩）'}
          </button>
          {snapshot && (
            <button type="button" onClick={() => void handleClear()} data-testid="cn-drops-clear-btn">
              清除缓存
            </button>
          )}
        </div>
      </div>

      {statusNote && <p className="microcopy" data-testid="cn-drops-status">{statusNote}</p>}
      {error && <p className="warning" role="alert">{error}</p>}

      {!snapshot ? (
        <div className="guide-notice" data-testid="cn-drops-empty-notice">
          <p>
            本机尚未下载全中文掉落库。点击右上角按钮即可按需拉取（收录约 2,774 件官方物品与 42,502 条真实掉率），下载一次后**完全离线毫秒级中文检索**。
          </p>
        </div>
      ) : (
        <>
          <p className="microcopy" data-testid="cn-drops-meta">
            本机已缓存：<b>{snapshot.totalItems.toLocaleString()}</b> 件物品 /{' '}
            <b>{snapshot.totalRecords.toLocaleString()}</b> 条掉率
            {snapshot.officialLastUpdate ? ` · DE 官方表日期：${snapshot.officialLastUpdate}` : ''}
          </p>

          <div className="riven-form-grid">
            <label style={{gridColumn: '1 / -1'}}>
              搜任意物品中文名或英文名（如：阿耶精华、奥罗金电池、Forma、战甲部件、MOD）
              <input
                type="search"
                value={query}
                placeholder="输入中文或英文关键词，实时过滤…"
                onChange={e => setQuery(e.target.value)}
                data-testid="cn-drops-input"
              />
            </label>
          </div>

          <div className="chips">
            {SAMPLE_QUERIES.map(q => (
              <button key={q} type="button" onClick={() => setQuery(q)}>
                {q}
              </button>
            ))}
          </div>

          <div className="ws-fissure-filters" role="group" aria-label="掉落来源分类">
            {(Object.keys(CN_DROP_CATEGORY_LABELS) as CnDropCategoryFilter[]).map(cat => (
              <button
                key={cat}
                type="button"
                aria-pressed={category === cat}
                onClick={() => setCategory(cat)}
              >
                {CN_DROP_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          {!query.trim() ? (
            <p className="microcopy">输入物品名称或点上方示例词即可立刻列出全部官方中文掉落点与掉率。</p>
          ) : results.length === 0 ? (
            <p className="empty">未在当前分类下找到「{query}」的官方掉落记录；可切回「全部来源」或换短关键词重试。</p>
          ) : (
            <div className="cn-drops-list" data-testid="cn-drops-results">
              {results.map(item => (
                <article key={`${item.en}:${item.zh}`} className="cn-drop-card">
                  <div className="console-card-head" style={{marginBottom: 6}}>
                    <h4>
                      {item.zh}
                      {item.en && item.en !== item.zh ? <small>（{item.en}）</small> : null}
                    </h4>
                    <span className="ws-badge">{item.sources.length} 处来源</span>
                  </div>
                  <ul className="cn-drop-sources">
                    {item.sources.slice(0, 8).map((src, idx) => (
                      <li key={idx}>
                        <span className="cn-drop-loc">
                          {src.sourceZh}
                          {src.categoryZh ? <small> · {src.categoryZh}</small> : null}
                        </span>
                        <span className="cn-drop-rate">
                          <b>{src.chance.toFixed(2)}%</b>
                          {src.rarity ? `（${translateRarityZh(src.rarity)}）` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {item.sources.length > 8 && (
                    <details className="ws-trader-details">
                      <summary>展开剩余 {item.sources.length - 8} 处来源</summary>
                      <ul className="cn-drop-sources">
                        {item.sources.slice(8).map((src, idx) => (
                          <li key={idx}>
                            <span className="cn-drop-loc">
                              {src.sourceZh}
                              {src.categoryZh ? <small> · {src.categoryZh}</small> : null}
                            </span>
                            <span className="cn-drop-rate">
                              <b>{src.chance.toFixed(2)}%</b>
                              {src.rarity ? `（${translateRarityZh(src.rarity)}）` : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
