import {useEffect,useMemo,useState} from 'react';
import {INCARNON_SLOT_LABELS,type IncarnonSlot} from '../domain/incarnon-guides';
import {
  ALL_WEAPON_BUILDS,
  WEAPON_ARCHETYPE_LABELS,
  WEAPON_BUILD_META,
  WEAPON_SCENARIO_FILTERS,
  filterWeaponBuildGuides,
  findWeaponBuildGuide,
  findWeaponFamilyVariants,
  summarizeVariantAdvice,
  type WeaponBuildArchetype,
} from '../domain/weapon-builds';
import {
  WEAPON_KEEP_CATALOG,
  evaluateWeaponKeep,
  getKeepReferenceRows,
  type KeepFilterGroup,
} from '../domain/weapon-keep';
import {WeaponBuildCard} from './WeaponBuildCard';

export interface WeaponKeepFocus {
  mode?: 'keep' | 'builds';
  query?: string;
  nonce: number;
}

interface Props {
  initialFocus?: WeaponKeepFocus | null;
  defaultMode?: 'keep' | 'builds';
  onLookupWeapon?: (query: string) => void;
  onOpenRiven?: (weaponEnglish: string, slot: IncarnonSlot) => void;
  onOpenWarframe?: (warframeEnglish: string) => void;
}

const GROUP_TABS: {id: KeepFilterGroup; label: string}[] = [
  {id: 'all', label: '全部红线武器'},
  {id: 'ingredients', label: `⛔ 合成前置 (${WEAPON_KEEP_CATALOG.ingredients.length})`},
  {id: 'questOrRare', label: `⛔ 剧情/难重获 (${WEAPON_KEEP_CATALOG.questOrRare.length})`},
  {id: 'incarnons', label: `⚡ 灵化之源 (${WEAPON_KEEP_CATALOG.incarnons.length})`},
];

export function WeaponKeepPanel({
  initialFocus,
  defaultMode = 'keep',
  onLookupWeapon,
  onOpenRiven,
  onOpenWarframe,
}: Props) {
  const [mode, setMode] = useState<'keep' | 'builds'>(initialFocus?.mode ?? defaultMode);
  const [checkInput, setCheckInput] = useState('');
  const [group, setGroup] = useState<KeepFilterGroup>('all');

  // Universal weapon build & variant filters
  const [buildQuery, setBuildQuery] = useState(initialFocus?.mode === 'builds' ? (initialFocus.query ?? '') : '');
  const [slotFilter, setSlotFilter] = useState<'all' | IncarnonSlot>('all');
  const [archetypeFilter, setArchetypeFilter] = useState<'all' | Exclude<WeaponBuildArchetype, 'inferred'>>('all');
  const [scenarioFilter, setScenarioFilter] = useState<string>('全部场景');

  useEffect(() => {
    if (!initialFocus) return;
    if (initialFocus.mode === 'builds') {
      setMode('builds');
      setBuildQuery(initialFocus.query ?? '');
      setSlotFilter('all');
      setArchetypeFilter('all');
      setScenarioFilter('全部场景');
    } else if (initialFocus.mode === 'keep') {
      setMode('keep');
      if (initialFocus.query !== undefined) setCheckInput(initialFocus.query);
    }
  }, [initialFocus]);

  const quickEval = useMemo(() => {
    const trimmed = checkInput.trim();
    if (!trimmed) return null;
    return evaluateWeaponKeep(trimmed, trimmed);
  }, [checkInput]);

  const quickBuildGuide = useMemo(() => {
    const trimmed = checkInput.trim();
    if (!trimmed) return null;
    return findWeaponBuildGuide(trimmed, trimmed);
  }, [checkInput]);

  const quickFamilyAdvice = useMemo(() => {
    const trimmed = checkInput.trim();
    if (!trimmed || quickBuildGuide) return null;
    const fam = findWeaponFamilyVariants(trimmed, trimmed);
    const advice = summarizeVariantAdvice(fam);
    return advice ? {advice, variants: fam} : null;
  }, [checkInput, quickBuildGuide]);

  const rows = useMemo(() => getKeepReferenceRows(checkInput, group), [checkInput, group]);

  const filteredBuilds = useMemo(
    () => filterWeaponBuildGuides(buildQuery, slotFilter, archetypeFilter, scenarioFilter),
    [buildQuery, slotFilter, archetypeFilter, scenarioFilter],
  );

  return (
    <section className="panel weapon-keep-panel" aria-label="武器留卖与全武器配卡指南" data-testid="weapon-keep-panel">
      <div className="console-card-head">
        <div>
          <p className="eyebrow">ARSENAL &amp; BUILDS · 清仓防误卖 × P 版与全武器配卡场景</p>
          <h3>武器留卖与全武器配卡指南</h3>
          <p className="microcopy">
            {mode === 'keep' ? WEAPON_KEEP_CATALOG.note : WEAPON_BUILD_META.note}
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
            aria-selected={mode === 'builds'}
            aria-pressed={mode === 'builds'}
            onClick={() => setMode('builds')}
            data-testid="keep-subtab-incarnon"
          >
            🎯 全武器配卡与变体 ({ALL_WEAPON_BUILDS.length} 热门)
          </button>
        </div>
      </div>

      {mode === 'keep' ? (
        <>
          <div className="helminth-controls">
            <input
              type="search"
              aria-label="输入仓库武器名核查能否出售"
              placeholder="输入你军械库里的武器名（中英文均可，如：断骨剑、战刃、努寇、雷霆、拉特昂、托里德）…"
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
              className={`keep-compact-strip verdict-${quickEval.verdict}`}
              data-testid="weapon-keep-verdict"
            >
              <div className="keep-compact-main">
                <span className={`keep-badge verdict-${quickEval.verdict}`}>{quickEval.badge}</span>
                <span className="keep-compact-text">
                  <b>「{checkInput.trim()}」</b>：{quickEval.headline}
                  {quickEval.reasons[0] ? ` — ${quickEval.reasons[0]}` : ''}
                </span>
              </div>
              <div className="keep-compact-actions">
                {quickEval.reasons.length > 1 && (
                  <details className="keep-more-details">
                    <summary>更多原因 ({quickEval.reasons.length})</summary>
                    <ul>
                      {quickEval.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </details>
                )}
                {onLookupWeapon && (
                  <button type="button" onClick={() => onLookupWeapon(checkInput.trim())}>
                    查配方与面板 ⌕
                  </button>
                )}
              </div>
            </article>
          )}

          {quickFamilyAdvice && (
            <div className="weapon-variants-box" data-testid="keep-family-advice">
              <strong>同族高阶版本提醒：{quickFamilyAdvice.advice}</strong>
              <div className="chips">
                {quickFamilyAdvice.variants.map(v => (
                  <button
                    key={v.name}
                    type="button"
                    onClick={() => onLookupWeapon?.(v.name.split(/[（(]/)[0].replace(/[·・]/g, ' ').trim())}
                  >
                    {v.tag} · {v.name} ⌕
                  </button>
                ))}
              </div>
            </div>
          )}

          {quickBuildGuide && (
            <WeaponBuildCard
              guide={quickBuildGuide}
              compact
              onLookupWeapon={onLookupWeapon}
              onOpenRiven={onOpenRiven}
              onOpenWarframe={onOpenWarframe}
            />
          )}

          <div className="helminth-grid">
            {rows.length === 0 ? (
              <p className="microcopy">
                红线留存表中未匹配到「{checkInput.trim()}」（参见上方清仓建议；点上方按钮去「全能速查」可查看该武器的同族 P 版推荐与实时面板通用配卡）。
              </p>
            ) : (
              rows.map(row => {
                const hasGuide = Boolean(findWeaponBuildGuide(row.nameZh, row.english));
                return (
                  <article key={row.id} className="helminth-card" data-testid={'keep-row:' + row.id}>
                    <div className="candidate-tags">
                      <span className={row.group === 'incarnons' ? 'tag-focus' : 'tag-elig missing-prereq'}>
                        {row.groupLabel}
                      </span>
                      {hasGuide && <span className="tag-pref">含 P 版/变体配卡</span>}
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
                            setBuildQuery(row.nameZh);
                            setSlotFilter('all');
                            setArchetypeFilter('all');
                            setScenarioFilter('全部场景');
                            setMode('builds');
                          }}
                        >
                          🎯 看变体与配卡
                        </button>
                      )}
                      {onLookupWeapon && (
                        <button type="button" onClick={() => onLookupWeapon(row.nameZh.replace(/[·・]/g, ' ').trim())}>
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
              aria-label="搜索武器名、P版、赤毒/信条、配卡流派或适用场景"
              placeholder="搜武器名、版本或流派（如：战刃、努寇、葬铭、海克、塞多、近战影响、上毒、三傻、2000%）…"
              value={buildQuery}
              onChange={e => setBuildQuery(e.target.value)}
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
            <div className="ws-fissure-filters" role="group" aria-label="版本类型筛选">
              {(['all', 'prime', 'adversary', 'incarnon', 'special'] as const).map(a => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={archetypeFilter === a}
                  onClick={() => setArchetypeFilter(a)}
                  data-testid={`weapon-archetype-${a}`}
                >
                  {WEAPON_ARCHETYPE_LABELS[a]}
                </button>
              ))}
            </div>
            <div className="ws-fissure-filters" role="group" aria-label="适用场景筛选">
              {WEAPON_SCENARIO_FILTERS.map(sc => (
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

          <p className="microcopy">
            当前显示 {filteredBuilds.length} / {ALL_WEAPON_BUILDS.length} 把热门主力武器；未在精选列表里的冷门武器，直接在「全游戏实时检索」搜索即可自动推荐同族 P 版/强力变体并按实时面板生成通用配卡。
          </p>

          {filteredBuilds.length === 0 ? (
            <p className="empty">当前筛选下未找到匹配的武器配卡，可切换「全部槽位 / 全部版本类型 / 全部场景」查看。</p>
          ) : (
            <div className="incarnon-guide-list">
              {filteredBuilds.map(guide => (
                <WeaponBuildCard
                  key={guide.id}
                  guide={guide}
                  compact
                  onLookupWeapon={onLookupWeapon}
                  onOpenRiven={onOpenRiven}
                  onOpenWarframe={onOpenWarframe}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
