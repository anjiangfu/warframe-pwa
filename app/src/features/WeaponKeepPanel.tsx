import {useMemo,useState} from 'react';
import {
  INCARNON_GUIDES,
  INCARNON_GUIDE_META,
  INCARNON_SCENARIO_FILTERS,
  INCARNON_SLOT_LABELS,
  filterIncarnonGuides,
  findIncarnonGuide,
  type IncarnonSlot,
} from '../domain/incarnon-guides';
import {
  WEAPON_KEEP_CATALOG,
  evaluateWeaponKeep,
  getKeepReferenceRows,
  type KeepFilterGroup,
} from '../domain/weapon-keep';
import {IncarnonGuideCard} from './IncarnonGuideCard';

interface Props {
  onLookupWeapon?: (query: string) => void;
  onOpenRiven?: (weaponEnglish: string, slot: IncarnonSlot) => void;
}

const GROUP_TABS: {id: KeepFilterGroup; label: string}[] = [
  {id: 'all', label: '全部红线武器'},
  {id: 'ingredients', label: `⛔ 合成前置 (${WEAPON_KEEP_CATALOG.ingredients.length})`},
  {id: 'questOrRare', label: `⛔ 剧情/难重获 (${WEAPON_KEEP_CATALOG.questOrRare.length})`},
  {id: 'incarnons', label: `⚡ 灵化之源 (${WEAPON_KEEP_CATALOG.incarnons.length})`},
];

export function WeaponKeepPanel({onLookupWeapon, onOpenRiven}: Props) {
  const [mode, setMode] = useState<'keep' | 'incarnon-builds'>('keep');
  const [checkInput, setCheckInput] = useState('');
  const [group, setGroup] = useState<KeepFilterGroup>('all');

  // Incarnon build & scenario filters
  const [incarnonQuery, setIncarnonQuery] = useState('');
  const [slotFilter, setSlotFilter] = useState<'all' | IncarnonSlot>('all');
  const [scenarioFilter, setScenarioFilter] = useState<string>('全部场景');

  const quickEval = useMemo(() => {
    const trimmed = checkInput.trim();
    if (!trimmed) return null;
    return evaluateWeaponKeep(trimmed, trimmed);
  }, [checkInput]);

  const quickIncarnonGuide = useMemo(() => {
    const trimmed = checkInput.trim();
    if (!trimmed) return null;
    return findIncarnonGuide(trimmed, trimmed);
  }, [checkInput]);

  const rows = useMemo(() => getKeepReferenceRows(checkInput, group), [checkInput, group]);

  const filteredIncarnons = useMemo(
    () => filterIncarnonGuides(incarnonQuery, slotFilter, scenarioFilter),
    [incarnonQuery, slotFilter, scenarioFilter],
  );

  return (
    <section className="panel weapon-keep-panel" aria-label="武器留卖与灵化配卡指南" data-testid="weapon-keep-panel">
      <div className="console-card-head">
        <div>
          <p className="eyebrow">ARSENAL &amp; INCARNON · 清仓防误卖 × 灵化进化与配卡场景</p>
          <h3>武器留卖与灵化配卡指南</h3>
          <p className="microcopy">
            {mode === 'keep' ? WEAPON_KEEP_CATALOG.note : INCARNON_GUIDE_META.note}
          </p>
        </div>
        <div className="ws-fissure-filters" role="tablist" aria-label="武器指南子标签">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'keep'}
            aria-pressed={mode === 'keep'}
            onClick={() => setMode('keep')}
            data-testid="keep-subtab-cleanup"
          >
            🛡 清仓防误卖核查
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'incarnon-builds'}
            aria-pressed={mode === 'incarnon-builds'}
            onClick={() => setMode('incarnon-builds')}
            data-testid="keep-subtab-incarnon"
          >
            ⚡ 灵化进化与配卡 ({INCARNON_GUIDES.length} 热门)
          </button>
        </div>
      </div>

      {mode === 'keep' ? (
        <>
          <div className="helminth-controls">
            <input
              type="search"
              aria-label="输入仓库武器名核查能否出售"
              placeholder="输入你军械库里的武器名（中英文均可，如：断骨剑、拉特昂、托里德、Braton）…"
              value={checkInput}
              onChange={e => setCheckInput(e.target.value)}
              data-testid="weapon-keep-input"
            />
            <div className="chips">
              {GROUP_TABS.map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={group === tab.id}
                  onClick={() => setGroup(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {quickEval && (
            <article
              className={`keep-verdict-card verdict-${quickEval.verdict}`}
              data-testid="weapon-keep-verdict"
            >
              <div className="console-card-head">
                <div>
                  <span className={`keep-badge verdict-${quickEval.verdict}`}>{quickEval.badge}</span>
                  <h4>「{checkInput.trim()}」清仓建议</h4>
                </div>
                {onLookupWeapon && (
                  <button type="button" onClick={() => onLookupWeapon(checkInput.trim())}>
                    去全能速查核对配方与来源 ⌕
                  </button>
                )}
              </div>
              <p className="keep-headline">{quickEval.headline}</p>
              <ul>
                {quickEval.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
              <small>
                必核清单：{quickEval.checklist.join(' ')}（核对日期：{WEAPON_KEEP_CATALOG.checkedAt}）
              </small>
            </article>
          )}

          {quickIncarnonGuide && (
            <IncarnonGuideCard
              guide={quickIncarnonGuide}
              compact
              onLookupWeapon={onLookupWeapon}
              onOpenRiven={onOpenRiven}
            />
          )}

          <div className="helminth-grid">
            {rows.length === 0 ? (
              <p className="microcopy">
                红线留存表中未匹配到「{checkInput.trim()}」（参见上方清仓建议卡片，并建议确认水满 30 级后再出售）。
              </p>
            ) : (
              rows.map(row => {
                const hasGuide = Boolean(findIncarnonGuide(row.nameZh, row.english));
                return (
                  <article key={row.id} className="helminth-card" data-testid={'keep-row:' + row.id}>
                    <div className="candidate-tags">
                      <span className={row.group === 'incarnons' ? 'tag-focus' : 'tag-elig missing-prereq'}>
                        {row.groupLabel}
                      </span>
                      {hasGuide && <span className="tag-pref">含进化与配卡</span>}
                    </div>
                    <h4>
                      {row.nameZh}（{row.english}）
                    </h4>
                    <p>{row.detail}</p>
                    <div className="candidate-actions">
                      {hasGuide && (
                        <button
                          type="button"
                          className="primary"
                          onClick={() => {
                            setIncarnonQuery(row.nameZh);
                            setSlotFilter('all');
                            setScenarioFilter('全部场景');
                            setMode('incarnon-builds');
                          }}
                        >
                          ⚡ 看灵化进化与配卡
                        </button>
                      )}
                      {onLookupWeapon && (
                        <button type="button" onClick={() => onLookupWeapon(row.english)}>
                          查获取与制作材料 ⌕
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </>
      ) : (
        <div className="incarnon-browser" data-testid="incarnon-guide-browser">
          <div className="helminth-controls">
            <input
              type="search"
              aria-label="搜索灵化武器、配卡流派或适用场景"
              placeholder="搜武器名或流派（如：托里德、毒囊、近战影响、2000%、震地、破甲）…"
              value={incarnonQuery}
              onChange={e => setIncarnonQuery(e.target.value)}
              data-testid="incarnon-guide-input"
            />
            <div className="ws-fissure-filters" role="group" aria-label="槽位筛选">
              {(['all', 'primary', 'secondary', 'melee'] as const).map(s => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={slotFilter === s}
                  onClick={() => setSlotFilter(s)}
                  data-testid={`incarnon-slot-${s}`}
                >
                  {INCARNON_SLOT_LABELS[s]}
                </button>
              ))}
            </div>
            <div className="ws-fissure-filters" role="group" aria-label="适用场景筛选">
              {INCARNON_SCENARIO_FILTERS.map(sc => (
                <button
                  key={sc}
                  type="button"
                  aria-pressed={scenarioFilter === sc}
                  onClick={() => setScenarioFilter(sc)}
                  data-testid={`incarnon-scenario-${sc}`}
                >
                  {sc}
                </button>
              ))}
            </div>
          </div>

          {filteredIncarnons.length === 0 ? (
            <p className="empty">当前筛选下未找到匹配的灵化武器指南，可切换「全部槽位 / 全部场景」查看。</p>
          ) : (
            <div className="incarnon-guide-list">
              {filteredIncarnons.map(guide => (
                <IncarnonGuideCard
                  key={guide.id}
                  guide={guide}
                  compact
                  onLookupWeapon={onLookupWeapon}
                  onOpenRiven={onOpenRiven}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
