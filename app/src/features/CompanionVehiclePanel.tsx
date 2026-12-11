import {useEffect,useMemo,useState} from 'react';
import {
  COMPANION_CATEGORY_FILTERS,
  COMPANION_VEHICLE_ENTRIES,
  COMPANION_VEHICLE_META,
  filterCompanionVehicles,
  type CompanionCategory,
} from '../domain/build-theory';

interface Props {
  initialQuery?: string;
  onLookupWiki?: (query: string) => void;
}

export function CompanionVehiclePanel({initialQuery = '', onLookupWiki}: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<'all' | CompanionCategory>('all');

  useEffect(() => {
    setQuery(initialQuery);
    setCategory('all');
  }, [initialQuery]);

  const rows = useMemo(() => filterCompanionVehicles(query, category), [query, category]);

  return (
    <div className="incarnon-browser" data-testid="companion-vehicle-panel">
      <div className="helminth-controls">
        <input
          type="search"
          aria-label="搜索同伴、守护、同伴武器、曲翼或殁世机甲配卡"
          placeholder="搜装备或关键词（如：鹦鹉螺、迪里加、狐狸、冰冻激光、咬合、鞘翅、阿梅莎、虚空锐将、玛索隆、羁绊）…"
          value={query}
          onChange={e => setQuery(e.target.value)}
          data-testid="companion-search-input"
        />
        <div className="ws-fissure-filters" role="group" aria-label="同伴与载具分类筛选">
          {(['all', 'sentinel', 'beast', 'companion-weapon', 'archwing', 'necramech'] as const).map(
            cat => (
              <button
                key={cat}
                type="button"
                aria-pressed={category === cat}
                onClick={() => setCategory(cat)}
                data-testid={`comp-cat-${cat}`}
              >
                {COMPANION_CATEGORY_FILTERS[cat]}
              </button>
            ),
          )}
          {(query.trim() || category !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
            >
              ✕ 显示全部
            </button>
          )}
        </div>
      </div>

      <p className="microcopy">
        {COMPANION_VEHICLE_META.note}（当前显示 {rows.length} / {COMPANION_VEHICLE_ENTRIES.length} 项）
      </p>

      {rows.length === 0 ? (
        <p className="empty">未找到匹配的同伴或载具配卡，可切换「全部类别」查看。</p>
      ) : (
        <div className="incarnon-guide-list">
          {rows.map(item => (
            <article
              key={item.id}
              className="incarnon-guide-card companion-guide-card"
              data-testid={`companion-card:${item.id}`}
            >
              <div className="console-card-head" style={{marginBottom: 4}}>
                <div>
                  <p className="eyebrow">
                    {item.categoryZh} · {item.role}
                  </p>
                  <h4>
                    {item.nameZh}（{item.english}）
                  </h4>
                </div>
                <div className="wiki-detail-actions">
                  {onLookupWiki && (
                    <button
                      type="button"
                      onClick={() => onLookupWiki(item.nameZh.split(/[（(]/)[0].replace(/[·・]/g, ' ').trim())}
                    >
                      查获取与材料 ⌕
                    </button>
                  )}
                  <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                    官方 Wiki ↗
                  </a>
                </div>
              </div>

              <p className="incarnon-summary">{item.summary}</p>

              <div className="incarnon-meta-lines">
                <p>
                  <b>推荐版本：</b>
                  {item.recommendedVariant}
                </p>
                <p>
                  <b>搭配建议：</b>
                  {item.weaponPair}
                </p>
              </div>

              <div className="incarnon-build-box">
                <p>
                  <b>核心双语 MOD 配卡：</b>
                </p>
                <div className="chips" style={{margin: '4px 0'}}>
                  {item.coreMods.map(mod => (
                    <span key={mod}>{mod}</span>
                  ))}
                </div>
              </div>

              <div className="build-explain-box">
                <strong>💡 为什么这样配（机制原理）</strong>
                <p>{item.whyItWorks}</p>
              </div>

              <small className="microcopy">
                核验日期：{COMPANION_VEHICLE_META.checkedAt}（配卡属社区主流参考，具体极化可按个人习惯调整）
              </small>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
