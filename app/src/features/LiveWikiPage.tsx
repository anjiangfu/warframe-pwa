import {useCallback,useEffect,useMemo,useState} from 'react';
import {selectWikiItemId,type WikiFocus} from '../domain/wiki-navigation';
import {
  HELMINTH_CATALOG,
  buildExternalGuideLinks,
  filterHelminthEntries,
  type LiveDropRow,
  type LiveSearchResult,
  type LiveWikiItem,
} from '../domain/live-wiki';
import {findRivenWeapon} from '../domain/riven-weapons';
import {findWarframeBuild,modeLabelToSearchKeyword} from '../domain/warframe-builds';
import {
  WEAPON_BUILD_META,
  buildWeaponGuideForLiveItem,
  findWeaponBuildGuide,
} from '../domain/weapon-builds';
import {evaluateWeaponKeep} from '../domain/weapon-keep';
import type {WorldStateSnapshot} from '../domain/worldstate';
import type {PlannerDB} from '../storage/db';
import {
  clearLiveWikiCache,
  loadRecentWikiEntries,
  searchLiveDrops,
  searchLiveItems,
} from '../storage/live-wiki-cache';
import type {PinnedWikiTarget} from '../storage/pinned-targets-store';
import {CnDropsPanel} from './CnDropsPanel';
import {PatchFreshnessBar} from './PatchFreshnessBar';
import {RivenEvaluatorPanel,type RivenPrefill} from './RivenEvaluatorPanel';
import {WarframeAndModesPanel,type WarframePanelFocus} from './WarframeAndModesPanel';
import {WarframeBuildCard} from './WarframeBuildCard';
import {WeaponBuildCard} from './WeaponBuildCard';
import {WeaponKeepPanel,type WeaponKeepFocus} from './WeaponKeepPanel';

interface Props {
  initialFocus?: WikiFocus;
  db?: PlannerDB;
  online: boolean;
  worldState?: WorldStateSnapshot | null;
  onRefreshWorldState?: () => Promise<void>;
  pinnedIds: Set<string>;
  onPinTarget: (target: PinnedWikiTarget) => void;
  onUnpinTarget: (id: string) => void;
  onOpenConsole: () => void;
}

const QUICK_QUERIES = ['托里德', 'Rhino', 'Grendel', 'Orokin Cell', 'Burston Prime', 'Forma'];
const HELMINTH_TAGS = ['all', '增伤', '回蓝', '剥甲', '聚怪', '生存', '控场', '清图', '工具'];

export function LiveWikiPage({
  initialFocus,
  db,
  online,
  worldState = null,
  onRefreshWorldState,
  pinnedIds,
  onPinTarget,
  onUnpinTarget,
  onOpenConsole,
}: Props) {
  const [tab, setTab] = useState<'items' | 'drops' | 'warframes' | 'riven' | 'keep' | 'helminth'>('items');
  const [dropsPrefillQuery, setDropsPrefillQuery] = useState('');
  const [rivenPrefill, setRivenPrefill] = useState<RivenPrefill | null>(null);
  const [wfPanelFocus, setWfPanelFocus] = useState<WarframePanelFocus | null>(null);
  const [weaponKeepFocus, setWeaponKeepFocus] = useState<WeaponKeepFocus | null>(null);
  const [query, setQuery] = useState(initialFocus?.query ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<LiveSearchResult | null>(null);
  const [statusNote, setStatusNote] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [recent, setRecent] = useState<LiveSearchResult[]>([]);

  // Extra drop-table lookup for the selected item
  const [extraDrops, setExtraDrops] = useState<LiveDropRow[] | null>(null);
  const [dropsLoading, setDropsLoading] = useState(false);
  const [dropsError, setDropsError] = useState('');

  // Helminth tab state
  const [helminthQuery, setHelminthQuery] = useState('');
  const [helminthTag, setHelminthTag] = useState('all');

  useEffect(() => {
    let active = true;
    void loadRecentWikiEntries(db).then(list => {
      if (active) setRecent(list);
    });
    return () => {
      active = false;
    };
  }, [db]);

  const selectedItem: LiveWikiItem | undefined = useMemo(() => {
    if (!result?.items.length) return undefined;
    return result.items.find(i => i.id === selectedId) ?? result.items[0];
  }, [result, selectedId]);

  const helminthRows = useMemo(
    () => filterHelminthEntries(helminthQuery, helminthTag),
    [helminthQuery, helminthTag],
  );

  const runSearch = useCallback(async (input: string, forceRefresh = false, preferredId?: string) => {
    const trimmed = input.trim();
    if (!trimmed) {
      setError('请输入战甲、武器、材料、MOD 或遗物名称');
      return;
    }
    setTab('items');
    setQuery(trimmed);
    setLoading(true);
    setError('');
    setResult(null);
    setStatusNote('');
    setExtraDrops(null);
    setDropsError('');
    try {
      const {result: res, fromCache, staleFallback} = await searchLiveItems(trimmed, db, {
        forceRefresh,
      });
      setResult(res);
      setSelectedId(selectWikiItemId(res.items, preferredId));
      if (staleFallback) {
        setStatusNote('当前离线或网络波动，已展示本地历史缓存（可能已过期）。');
      } else if (fromCache) {
        setStatusNote(`命中本地缓存（${res.items.length} 条），点「强制刷新」可拉最新。`);
      } else {
        setStatusNote(`已从 WFCD 实时接口获取 ${res.items.length} 条结果并缓存至本机。`);
      }
      const updatedRecent = await loadRecentWikiEntries(db);
      setRecent(updatedRecent);
    } catch (e) {
      setError(
        !online
          ? '当前离线且本机没有该词条的历史缓存；联网查过一次后即可离线回看。'
          : e instanceof Error
            ? e.message
            : String(e),
      );
    } finally {
      setLoading(false);
    }
  }, [db, online]);

  useEffect(() => {
    if (initialFocus) void runSearch(initialFocus.query, false, initialFocus.itemId);
  }, [initialFocus, runSearch]);

  async function loadFullDropTable(item: LiveWikiItem) {
    const lookupTerm = item.englishName ?? item.name;
    setDropsLoading(true);
    setDropsError('');
    try {
      const rows = await searchLiveDrops(lookupTerm);
      setExtraDrops(rows);
    } catch (e) {
      setDropsError(e instanceof Error ? e.message : String(e));
    } finally {
      setDropsLoading(false);
    }
  }

  function togglePin(item: LiveWikiItem) {
    const pinId = 'wiki:' + item.id;
    if (pinnedIds.has(pinId)) {
      onUnpinTarget(pinId);
      return;
    }
    const compSummary = item.components
      .slice(0, 4)
      .map(c => `${c.nameZh}×${c.itemCount}`)
      .join('、');
    const firstDrop =
      item.drops[0]?.location ??
      item.components.find(c => c.drops.length > 0)?.drops[0]?.location ??
      item.components.find(c => c.locationHint)?.locationHint ??
      '全能速查 · 查看详情或官方 Wiki';
    const guides = buildExternalGuideLinks(item);
    onPinTarget({
      id: pinId,
      title: item.englishName && item.englishName !== item.name ? `${item.name}（${item.englishName}）` : item.name,
      where: firstDrop,
      why: compSummary ? `制造涉及：${compSummary}` : `${item.categoryZh}${item.masteryReq !== null ? ` · MR${item.masteryReq}` : ''}`,
      whatNext: item.components.length > 0 ? '对照部件与材料清单逐项刷取并铸造' : '前往对应掉落点刷取或交易获取',
      externalUrl: guides.officialWiki,
      addedAt: new Date().toISOString(),
    });
  }

  const guides = selectedItem ? buildExternalGuideLinks(selectedItem) : null;
  const isPinned = selectedItem ? pinnedIds.has('wiki:' + selectedItem.id) : false;

  const openWarframeGuide = useCallback((warframeQuery: string, subtab: 'builds' | 'modes' = 'builds') => {
    setWfPanelFocus(prev => ({subtab, query: warframeQuery, nonce: (prev?.nonce ?? 0) + 1}));
    setTab('warframes');
  }, []);

  const openWeaponBuildGuide = useCallback(
    (weaponQuery: string) => {
      if (findWeaponBuildGuide(weaponQuery, weaponQuery)) {
        setWeaponKeepFocus(prev => ({mode: 'builds', query: weaponQuery, nonce: (prev?.nonce ?? 0) + 1}));
        setTab('keep');
      } else {
        void runSearch(weaponQuery);
      }
    },
    [runSearch],
  );

  return (
    <section className="live-wiki-page" aria-label="全能活百科与大嘴移植速查">
      <header className="section-heading">
        <div>
          <p className="eyebrow">LIVE COMPANION WIKI · 全游戏实时速查 &amp; 大嘴移植</p>
          <h2>全能速查</h2>
          <button type="button" onClick={onOpenConsole}>← 返回行动台</button>
          {initialFocus?.itemId && query === initialFocus.query &&
            (!selectedItem || selectedItem.id === initialFocus.itemId) &&
            pinnedIds.has('wiki:' + initialFocus.itemId) && (
            <p role="status">✓ 已置顶到行动台</p>
          )}
          <p>
            直连 WFCD 开源全游戏数据库（中英文通搜）：查任意战甲、武器、制作材料、部件掉落、紫卡鉴别、清仓防误卖与大嘴移植技能；搜到后可一键加入「今日行动台」或直达 B站/维基查配卡。
          </p>
        </div>
        <div className="wiki-mode-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'items'}
            onClick={() => setTab('items')}
            data-testid="wiki-tab-items"
          >
            全游戏实时检索
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'drops'}
            onClick={() => setTab('drops')}
            data-testid="wiki-tab-drops"
          >
            全中文掉落表
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'warframes'}
            onClick={() => setTab('warframes')}
            data-testid="wiki-tab-warframes"
          >
            战甲/同伴与配卡教学
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'keep'}
            onClick={() => setTab('keep')}
            data-testid="wiki-tab-keep"
          >
            留卖与全武器配卡
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'riven'}
            onClick={() => setTab('riven')}
            data-testid="wiki-tab-riven"
          >
            紫卡鉴别
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'helminth'}
            onClick={() => setTab('helminth')}
            data-testid="wiki-tab-helminth"
          >
            大嘴移植 ({HELMINTH_CATALOG.entries.length})
          </button>
        </div>
      </header>

      <PatchFreshnessBar
        worldState={worldState}
        catalogCheckedAt={WEAPON_BUILD_META.checkedAt}
        online={online}
        onRefreshPatchData={async () => {
          await clearLiveWikiCache(db);
          setRecent([]);
          if (online && onRefreshWorldState) {
            await onRefreshWorldState();
          }
          if (online && result?.query) {
            await runSearch(result.query, true, selectedItem?.id);
          }
        }}
      />

      {tab === 'items' && (
        <>
          <section className="panel wiki-search-box">
            <form
              className="wiki-search-form"
              onSubmit={e => {
                e.preventDefault();
                void runSearch(query, false);
              }}
            >
              <input
                type="search"
                aria-label="搜索全游戏战甲、武器、材料或遗物"
                placeholder="输入中文或英文名，如：托里德、犀牛、Orokin Cell、Burston Prime…"
                value={query}
                onChange={e => setQuery(e.target.value)}
                data-testid="live-wiki-input"
              />
              <button
                type="submit"
                className="primary"
                disabled={loading}
                data-testid="live-wiki-submit"
              >
                {loading ? '查询中…' : '⌕ 实时查询'}
              </button>
              {result && (
                <button
                  type="button"
                  disabled={loading || !online}
                  onClick={() => void runSearch(result.query, true, selectedItem?.id)}
                >
                  ↻ 强制刷新
                </button>
              )}
            </form>

            <div className="chips wiki-quick-chips">
              {QUICK_QUERIES.map(term => (
                <button key={term} type="button" onClick={() => void runSearch(term)}>
                  {term}
                </button>
              ))}
            </div>

            {recent.length > 0 && (
              <div className="wiki-recent-row">
                <small>最近查过（离线可看）：</small>
                <div className="chips">
                  {recent.slice(0, 8).map(entry => (
                    <button
                      key={entry.query}
                      type="button"
                      onClick={() => {
                        setQuery(entry.query);
                        setResult(entry);
                        setSelectedId(entry.items[0]?.id ?? '');
                        setExtraDrops(null);
                        setStatusNote(`已载入本机缓存「${entry.query}」（${entry.items.length} 条）。`);
                        setError('');
                      }}
                    >
                      {entry.query}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {statusNote && <p className="microcopy" data-testid="live-wiki-status">{statusNote}</p>}
            {error && <p className="warning" role="alert">{error}</p>}
          </section>

          {result && (
            <div className="wiki-columns">
              <aside className="panel wiki-results-col" aria-label="查询结果列表">
                <h3>匹配结果（{result.items.length}）</h3>
                {result.items.length === 0 ? (
                  <p className="empty">
                    未找到「{result.query}」。部分道具在 WFCD 接口中用英文名命中率更高，可尝试输入英文原名或缩短关键词。
                  </p>
                ) : (
                  <div className="wiki-result-list">
                    {result.items.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={selectedItem?.id === item.id ? 'active' : ''}
                        data-testid={'wiki-item:' + item.id}
                        onClick={() => {
                          setSelectedId(item.id);
                          setExtraDrops(null);
                          setDropsError('');
                        }}
                      >
                        <strong>{item.name}</strong>
                        <small>
                          {item.englishName && item.englishName !== item.name ? `${item.englishName} · ` : ''}
                          {item.categoryZh}
                          {item.masteryReq !== null ? ` · MR${item.masteryReq}` : ''}
                        </small>
                      </button>
                    ))}
                  </div>
                )}
              </aside>

              {selectedItem && guides && (
                <article className="panel wiki-detail-col" data-testid="live-wiki-detail">
                  <div className="console-card-head">
                    <div>
                      <p className="eyebrow">
                        {selectedItem.categoryZh}
                        {selectedItem.masteryReq !== null ? ` · 段位要求 MR${selectedItem.masteryReq}` : ''}
                        {selectedItem.tradable ? ' · 可玩家交易' : ''}
                      </p>
                      <h3>
                        {selectedItem.name}
                        {selectedItem.englishName && selectedItem.englishName !== selectedItem.name
                          ? `（${selectedItem.englishName}）`
                          : ''}
                      </h3>
                    </div>
                    <div className="wiki-detail-actions">
                      <button
                        type="button"
                        className={isPinned ? '' : 'primary'}
                        onClick={() => togglePin(selectedItem)}
                        data-testid="wiki-pin-btn"
                      >
                        {isPinned ? '✓ 已加入行动台（点击移出）' : '＋ 加入今日行动台'}
                      </button>
                      {isPinned && (
                        <button type="button" onClick={onOpenConsole}>
                          去行动台看 ↗
                        </button>
                      )}
                    </div>
                  </div>

                  {selectedItem.description && <p className="wiki-desc">{selectedItem.description}</p>}

                  {(selectedItem.buildPrice !== null ||
                    selectedItem.buildTimeHours !== null ||
                    selectedItem.disposition !== null) && (
                    <div className="chips wiki-meta-chips">
                      {selectedItem.buildPrice !== null && (
                        <span>
                          铸造费用 <b>{selectedItem.buildPrice.toLocaleString()} 星币</b>
                        </span>
                      )}
                      {selectedItem.buildTimeHours !== null && (
                        <span>
                          铸造耗时 <b>{selectedItem.buildTimeHours} 小时</b>
                        </span>
                      )}
                      {selectedItem.disposition !== null && (
                        <span>
                          紫卡倾向{' '}
                          <b>
                            {selectedItem.disposition}/5 星
                            {selectedItem.omegaAttenuation !== null
                              ? ` (${selectedItem.omegaAttenuation.toFixed(2)})`
                              : ''}
                          </b>
                        </span>
                      )}
                      {selectedItem.weaponStats?.criticalChance !== null &&
                        selectedItem.weaponStats?.criticalChance !== undefined && (
                          <span>
                            暴击率 <b>{selectedItem.weaponStats.criticalChance}%</b>
                            {selectedItem.weaponStats.criticalMultiplier !== null
                              ? ` (${selectedItem.weaponStats.criticalMultiplier}x)`
                              : ''}
                          </span>
                        )}
                      {selectedItem.weaponStats?.procChance !== null &&
                        selectedItem.weaponStats?.procChance !== undefined && (
                          <span>
                            触发率 <b>{selectedItem.weaponStats.procChance}%</b>
                          </span>
                        )}
                    </div>
                  )}

                  {/* 武器详情页自动联动：清仓防误卖红绿灯 + P版/多版本配卡推荐（精选+全武器面板推演） + 一键紫卡鉴别 */}
                  {['Primary', 'Secondary', 'Melee', 'Arch-Gun', 'Arch-Melee'].includes(
                    selectedItem.category,
                  ) && (() => {
                    const keep = evaluateWeaponKeep(selectedItem.name, selectedItem.englishName, {
                      isPrime: selectedItem.isPrime,
                      category: selectedItem.category,
                      parentsFromApi: selectedItem.parents,
                    });
                    const weaponGuide = buildWeaponGuideForLiveItem(selectedItem);
                    return (
                      <>
                        <div
                          className={`keep-verdict-card verdict-${keep.verdict}`}
                          data-testid="wiki-weapon-keep-card"
                        >
                          <div className="console-card-head">
                            <span className={`keep-badge verdict-${keep.verdict}`}>{keep.badge}</span>
                            <button
                              type="button"
                              data-testid="wiki-open-riven-btn"
                              onClick={() => {
                                const dictHit =
                                  findRivenWeapon(selectedItem.englishName ?? '') ??
                                  findRivenWeapon(selectedItem.name);
                                const fallbackCat =
                                  selectedItem.category === 'Melee' || selectedItem.category === 'Arch-Melee'
                                    ? 'melee'
                                    : selectedItem.category === 'Secondary'
                                      ? 'pistol'
                                      : selectedItem.category === 'Arch-Gun'
                                        ? 'archgun'
                                        : 'rifle';
                                setRivenPrefill({
                                  weaponName: selectedItem.englishName ?? selectedItem.name,
                                  weaponKind:
                                    selectedItem.category === 'Melee' ||
                                    selectedItem.category === 'Arch-Melee'
                                      ? 'melee'
                                      : 'gun',
                                  rivenCategory: dictHit?.type ?? fallbackCat,
                                  disposition: selectedItem.disposition,
                                  omegaAttenuation: selectedItem.omegaAttenuation,
                                });
                                setTab('riven');
                              }}
                            >
                              紫卡鉴别与行情 ↗
                            </button>
                          </div>
                          <p className="keep-headline">{keep.headline}</p>
                          {keep.reasons.length > 0 && (
                            <ul>
                              {keep.reasons.map((reason, idx) => (
                                <li key={idx}>{reason}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                        {weaponGuide && (
                          <WeaponBuildCard
                            guide={weaponGuide}
                            liveOmegaAttenuation={selectedItem.omegaAttenuation}
                            liveDisposition={selectedItem.disposition}
                            onLookupWeapon={q => void runSearch(q)}
                            onOpenWarframe={wf => openWarframeGuide(wf, 'builds')}
                          />
                        )}
                      </>
                    );
                  })()}

                  {/* 战甲详情页自动联动：战甲推荐配卡 + 枪/刀架适配武器 */}
                  {selectedItem.category === 'Warframes' && (() => {
                    const wfGuide = findWarframeBuild(selectedItem.name, selectedItem.englishName);
                    if (!wfGuide) return null;
                    return (
                      <WarframeBuildCard
                        guide={wfGuide}
                        onLookupWeapon={openWeaponBuildGuide}
                        onOpenMode={modeName => openWarframeGuide(modeLabelToSearchKeyword(modeName), 'modes')}
                      />
                    );
                  })()}

                  {/* 一键外部查配卡与深度攻略 */}
                  <div className="wiki-ext-bar">
                    <span>查配卡 / 深度攻略：</span>
                    <a href={guides.huijiWiki} target="_blank" rel="noreferrer">
                      灰机维基中文 ↗
                    </a>
                    <a href={guides.officialWiki} target="_blank" rel="noreferrer">
                      官方 Wiki ↗
                    </a>
                    <a href={guides.bilibiliBuild} target="_blank" rel="noreferrer">
                      B站搜配卡 ↗
                    </a>
                    <a href={guides.overframe} target="_blank" rel="noreferrer">
                      Overframe 配卡 ↗
                    </a>
                  </div>

                  {/* 大嘴移植技能联动高亮 */}
                  {selectedItem.helminth && (
                    <div className="wiki-helminth-box" data-testid="wiki-helminth-highlight">
                      <p className="eyebrow">大嘴（Helminth）吸取移植技能</p>
                      <strong>
                        {selectedItem.helminth.abilityZh}（{selectedItem.helminth.abilityEn}）
                      </strong>
                      <p>{selectedItem.helminth.fitHint}</p>
                    </div>
                  )}

                  {/* 制作配方材料与部件来源 */}
                  {selectedItem.components.length > 0 && (
                    <section className="wiki-section">
                      <h4>制作材料与部件来源（点材料可继续查刷取地点）</h4>
                      <div className="wiki-comp-list">
                        {selectedItem.components.map((comp, idx) => (
                          <div key={comp.uniqueName + idx} className="wiki-comp-card">
                            <div className="wiki-comp-head">
                              <strong>
                                {comp.nameZh} × {comp.itemCount}
                              </strong>
                              {comp.name.toLowerCase() !== 'blueprint' && (
                                <button
                                  type="button"
                                  onClick={() => void runSearch(comp.name)}
                                  data-testid={'wiki-drill:' + comp.name}
                                >
                                  查此材料获取 ⌕
                                </button>
                              )}
                            </div>
                            {comp.locationHint && (
                              <p className="wiki-loc-hint">常见产区：{comp.locationHint}</p>
                            )}
                            {comp.drops.length > 0 && (
                              <ul className="wiki-drop-ul">
                                {comp.drops.slice(0, 6).map((d, i) => (
                                  <li key={i}>
                                    <span>{d.location}</span>
                                    <b>
                                      {d.chance !== null ? `${d.chance}%` : ''}
                                      {d.rarity ? ` · ${d.rarity}` : ''}
                                    </b>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* 物品本身掉落 + 一键扩展官方全掉落表 */}
                  <section className="wiki-section">
                    <div className="console-card-head">
                      <h4>掉落出处</h4>
                      <button
                        type="button"
                        disabled={dropsLoading || !online}
                        onClick={() => void loadFullDropTable(selectedItem)}
                        data-testid="wiki-load-drops-btn"
                      >
                        {dropsLoading ? '查询全表中…' : '⌕ 查官方全掉落表'}
                      </button>
                    </div>
                    {dropsError && <p className="warning">{dropsError}</p>}
                    {selectedItem.drops.length > 0 && !extraDrops && (
                      <ul className="wiki-drop-ul">
                        {selectedItem.drops.slice(0, 12).map((d, i) => (
                          <li key={i}>
                            <span>
                              {d.location}
                              {d.item ? `（${d.item}）` : ''}
                            </span>
                            <b>
                              {d.chance !== null ? `${d.chance}%` : ''}
                              {d.rarity ? ` · ${d.rarity}` : ''}
                            </b>
                          </li>
                        ))}
                      </ul>
                    )}
                    {extraDrops && (
                      extraDrops.length === 0 ? (
                        <p className="microcopy">
                          官方掉落表未直接匹配该名称（部分武器蓝图在商店/氏族道场/集团兑换，请查看上方灰机维基或官方 Wiki）。
                        </p>
                      ) : (
                        <ul className="wiki-drop-ul" data-testid="wiki-extra-drops">
                          {extraDrops.slice(0, 20).map((d, i) => (
                            <li key={i}>
                              <span>
                                {d.location} · {d.item}
                              </span>
                              <b>
                                {d.chance !== null ? `${d.chance}%` : ''}
                                {d.rarity ? ` · ${d.rarity}` : ''}
                              </b>
                            </li>
                          ))}
                        </ul>
                      )
                    )}
                    {selectedItem.drops.length === 0 && !extraDrops && (
                      <p className="microcopy">
                        本条目未内嵌直接掉落表（常见于商店蓝图、氏族道场、集团兑换或需展开上方部件查看）。可点击「查官方全掉落表」或切到「全中文掉落表」搜索。
                      </p>
                    )}
                    <div className="ws-item-actions">
                      <button
                        type="button"
                        onClick={() => {
                          setDropsPrefillQuery(selectedItem.name);
                          setTab('drops');
                        }}
                        data-testid="wiki-jump-cn-drops"
                      >
                        用全中文掉落表检索「{selectedItem.name}」⌕
                      </button>
                    </div>
                  </section>

                  {/* 战甲技能列表 */}
                  {selectedItem.abilities.length > 0 && (
                    <section className="wiki-section">
                      <h4>战甲技能一览</h4>
                      <div className="wiki-ability-grid">
                        {selectedItem.abilities.map((ab, idx) => (
                          <div key={ab.name + idx} className="wiki-ability-card">
                            <strong>
                              {idx + 1}. {ab.name}
                            </strong>
                            <p>{ab.description}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </article>
              )}
            </div>
          )}
        </>
      )}

      {tab === 'drops' && <CnDropsPanel db={db} online={online} initialQuery={dropsPrefillQuery} />}

      {tab === 'warframes' && (
        <WarframeAndModesPanel
          initialFocus={wfPanelFocus}
          onLookupWiki={term => void runSearch(term)}
          onOpenWeaponBuild={openWeaponBuildGuide}
        />
      )}

      {tab === 'riven' && (
        <RivenEvaluatorPanel
          key={rivenPrefill ? `${rivenPrefill.weaponName}:${rivenPrefill.weaponKind}:${rivenPrefill.disposition}` : 'default'}
          db={db}
          online={online}
          prefill={rivenPrefill}
          onLookupWeapon={term => void runSearch(term)}
        />
      )}

      {tab === 'keep' && (
        <WeaponKeepPanel
          initialFocus={weaponKeepFocus}
          onLookupWeapon={term => void runSearch(term)}
          onOpenWarframe={wf => openWarframeGuide(wf, 'builds')}
          onOpenRiven={(weaponEnglish, slot) => {
            const dictHit = findRivenWeapon(weaponEnglish);
            setRivenPrefill({
              weaponName: weaponEnglish,
              weaponKind: slot === 'melee' ? 'melee' : 'gun',
              rivenCategory: dictHit?.type ?? (slot === 'melee' ? 'melee' : slot === 'secondary' ? 'pistol' : 'rifle'),
              disposition: null,
            });
            setTab('riven');
          }}
        />
      )}

      {tab === 'helminth' && (
        <section className="panel helminth-panel" data-testid="helminth-panel">
          <div className="console-card-head">
            <div>
              <p className="eyebrow">HELMINTH SUBSUME · 全战甲大嘴移植技能速查</p>
              <h3>大嘴移植技能与定位</h3>
            </div>
          </div>
          <p className="microcopy">{HELMINTH_CATALOG.note}</p>

          <div className="helminth-controls">
            <input
              type="search"
              aria-label="筛选大嘴移植技能或战甲"
              placeholder="搜战甲名、技能名或效果（如：滋养、战吼、剥甲、Rhino）…"
              value={helminthQuery}
              onChange={e => setHelminthQuery(e.target.value)}
              data-testid="helminth-search-input"
            />
            <div className="chips">
              {HELMINTH_TAGS.map(t => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={helminthTag === t}
                  onClick={() => setHelminthTag(t)}
                >
                  {t === 'all' ? '全部定位' : t}
                </button>
              ))}
            </div>
          </div>

          <div className="helminth-grid">
            {helminthRows.map(entry => (
              <article key={entry.id} className="helminth-card" data-testid={'helminth:' + entry.id}>
                <div className="candidate-tags">
                  {entry.tags.map(tag => (
                    <span key={tag} className="tag-focus">
                      {tag}
                    </span>
                  ))}
                </div>
                <h4>
                  {entry.abilityZh}（{entry.abilityEn}）
                </h4>
                <p className="helminth-source">
                  来源战甲：<b>{entry.warframeZh}（{entry.warframeEn}）</b>
                </p>
                <p>{entry.fitHint}</p>
                {entry.warframeEn !== 'Helminth' && (
                  <div className="candidate-actions">
                    <button
                      type="button"
                      onClick={() => void runSearch(entry.warframeEn)}
                      data-testid={'helminth-lookup:' + entry.id}
                    >
                      查 {entry.warframeZh} 获取与材料 ⌕
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
