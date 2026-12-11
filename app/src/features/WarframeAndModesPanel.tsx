import {useEffect,useMemo,useState} from 'react';
import {COMPANION_VEHICLE_ENTRIES} from '../domain/build-theory';
import {
  GAME_MODES,
  GAME_MODE_META,
  GAME_MODE_TIER_FILTERS,
  WARFRAME_BUILDS,
  WARFRAME_BUILD_META,
  WARFRAME_ROLE_FILTERS,
  filterGameModes,
  filterWarframeBuilds,
  modeLabelToSearchKeyword,
  type GameModeTier,
  type WarframeRole,
} from '../domain/warframe-builds';
import {BuildWorkshopPanel} from './BuildWorkshopPanel';
import {CompanionVehiclePanel} from './CompanionVehiclePanel';
import {WarframeBuildCard} from './WarframeBuildCard';

export interface WarframePanelFocus {
  subtab?: 'builds' | 'modes' | 'companions' | 'workshop';
  query?: string;
  nonce: number;
}

interface Props {
  initialFocus?: WarframePanelFocus | null;
  hideSecondarySubtabs?: boolean;
  onSubtabChange?: (next: 'builds' | 'modes' | 'companions' | 'workshop') => void;
  onLookupWiki?: (query: string) => void;
  onOpenWeaponBuild?: (weaponQuery: string) => void;
}

export function WarframeAndModesPanel({
  initialFocus,
  hideSecondarySubtabs = false,
  onSubtabChange,
  onLookupWiki,
  onOpenWeaponBuild,
}: Props) {
  const [subtab, setSubtab] = useState<'builds' | 'modes' | 'companions' | 'workshop'>(
    initialFocus?.subtab ?? 'builds',
  );
  const [wfQuery, setWfQuery] = useState(initialFocus?.subtab !== 'modes' ? (initialFocus?.query ?? '') : '');
  const [wfRole, setWfRole] = useState<'all' | WarframeRole>('all');

  const [modeQuery, setModeQuery] = useState(initialFocus?.subtab === 'modes' ? (initialFocus?.query ?? '') : '');
  const [modeTier, setModeTier] = useState<'all' | GameModeTier>('all');

  useEffect(() => {
    if (!initialFocus) return;
    const nextTab = initialFocus.subtab ?? 'builds';
    setSubtab(nextTab);
    if (nextTab === 'builds') {
      setWfQuery(initialFocus.query ?? '');
      setWfRole('all');
    } else if (nextTab === 'modes') {
      setModeQuery(initialFocus.query ?? '');
      setModeTier('all');
    }
  }, [initialFocus]);

  const filteredWarframes = useMemo(
    () => filterWarframeBuilds(wfQuery, wfRole),
    [wfQuery, wfRole],
  );

  const filteredModes = useMemo(
    () => filterGameModes(modeQuery, modeTier),
    [modeQuery, modeTier],
  );

  function switchSubtab(next: 'builds' | 'modes' | 'companions' | 'workshop') {
    setSubtab(next);
    onSubtabChange?.(next);
  }

  function jumpToWarframe(warframeEn: string) {
    setWfQuery(warframeEn);
    setWfRole('all');
    switchSubtab('builds');
  }

  function jumpToMode(modeName: string) {
    setModeQuery(modeLabelToSearchKeyword(modeName));
    setModeTier('all');
    switchSubtab('modes');
  }

  return (
    <section
      className="panel warframe-modes-panel"
      aria-label="战甲配卡与核心玩法模式指南"
      data-testid="warframe-modes-panel"
    >
      <div className="console-card-head">
        <div>
          <p className="eyebrow">WARFRAMES · MODES · COMPANIONS · BUILD WORKSHOP</p>
          <h3>战甲、同伴/载具配卡与玩法教学</h3>
          <p className="microcopy">
            {subtab === 'builds'
              ? WARFRAME_BUILD_META.note
              : subtab === 'modes'
                ? GAME_MODE_META.note
                : subtab === 'companions'
                  ? '覆盖同伴 2.0 羁绊体系、主流守护/野兽/同伴武器，以及曲翼（鞘翅/阿梅莎）与殁世机甲（虚空锐将/远古钩铳/玛索隆）。'
                  : '互动推演 + 底层乘区心法：不再只会抄作业，教你根据暴率、触发、剥甲与场景自己配出合理卡组！'}
          </p>
        </div>
        <div className="ws-fissure-filters" role="tablist" aria-label="战甲与模式子标签">
          <button
            type="button"
            role="tab"
            aria-selected={subtab === 'builds'}
            aria-pressed={subtab === 'builds'}
            onClick={() => switchSubtab('builds')}
            data-testid="wf-subtab-builds"
          >
            🛡 战甲配卡与枪/刀架 ({WARFRAME_BUILDS.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subtab === 'modes'}
            aria-pressed={subtab === 'modes'}
            onClick={() => switchSubtab('modes')}
            data-testid="wf-subtab-modes"
          >
            🧭 核心玩法模式 ({GAME_MODES.length})
          </button>
          {!hideSecondarySubtabs && (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={subtab === 'companions'}
                aria-pressed={subtab === 'companions'}
                onClick={() => switchSubtab('companions')}
                data-testid="wf-subtab-companions"
              >
                🐾 同伴/曲翼/机甲 ({COMPANION_VEHICLE_ENTRIES.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subtab === 'workshop'}
                aria-pressed={subtab === 'workshop'}
                onClick={() => switchSubtab('workshop')}
                data-testid="wf-subtab-workshop"
              >
                🎓 配卡教学工坊
              </button>
            </>
          )}
        </div>
      </div>

      {subtab === 'builds' && (
        <div className="incarnon-browser" data-testid="warframe-builds-browser">
          <div className="helminth-controls">
            <input
              type="search"
              aria-label="搜索战甲名、俗称、枪架刀架或适配武器"
              placeholder="搜战甲名/俗称/武器/大嘴（如：毒妈、库勒沃、亡魂、赤毒鳄神、和谐、滋养、战吼）…"
              value={wfQuery}
              onChange={e => setWfQuery(e.target.value)}
              data-testid="wf-build-input"
            />
            <div className="ws-fissure-filters" role="group" aria-label="战甲定位筛选">
              {WARFRAME_ROLE_FILTERS.map(role => (
                <button
                  key={role}
                  type="button"
                  aria-pressed={wfRole === role}
                  onClick={() => setWfRole(role)}
                  data-testid={`wf-role-${role}`}
                >
                  {role === 'all' ? '全部定位' : role}
                </button>
              ))}
            </div>
          </div>

          <div className="console-card-head">
            <p className="microcopy" style={{margin: 0}}>
              当前显示 {filteredWarframes.length} / {WARFRAME_BUILDS.length} 个主流战甲；点战甲卡内的武器可直接跳查配卡，点武器卡内的战甲也可直接跳回此处。
            </p>
            {(wfQuery.trim() || wfRole !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setWfQuery('');
                  setWfRole('all');
                }}
              >
                ✕ 显示全部战甲
              </button>
            )}
          </div>

          {filteredWarframes.length === 0 ? (
            <p className="empty">未匹配到战甲，可清空筛选或切换「全部定位」浏览全部主流战甲。</p>
          ) : (
            <div className="incarnon-guide-list">
              {filteredWarframes.map(wf => (
                <WarframeBuildCard
                  key={wf.id}
                  guide={wf}
                  compact
                  onLookupWarframe={onLookupWiki}
                  onLookupWeapon={onOpenWeaponBuild ?? onLookupWiki}
                  onOpenMode={jumpToMode}
                />
              ))}
            </div>
          )}
        </div>
      )}
      {subtab === 'modes' && (
        <div className="incarnon-browser" data-testid="game-modes-browser">
          <div className="helminth-controls">
            <input
              type="search"
              aria-label="搜索游戏模式、核心奖励或推荐战甲"
              placeholder="搜模式或奖励（如：源力石、镀层、灵化、紫卡、中断、仲裁、内融核心、星币、三傻）…"
              value={modeQuery}
              onChange={e => setModeQuery(e.target.value)}
              data-testid="game-mode-input"
            />
            <div className="ws-fissure-filters" role="group" aria-label="模式分类筛选">
              {GAME_MODE_TIER_FILTERS.map(tier => (
                <button
                  key={tier}
                  type="button"
                  aria-pressed={modeTier === tier}
                  onClick={() => setModeTier(tier)}
                  data-testid={`mode-tier-${tier}`}
                >
                  {tier === 'all' ? '全部模式' : tier}
                </button>
              ))}
              {(modeQuery.trim() || modeTier !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setModeQuery('');
                    setModeTier('all');
                  }}
                >
                  ✕ 显示全部模式
                </button>
              )}
            </div>
          </div>

          {filteredModes.length === 0 ? (
            <p className="empty">未找到匹配的游戏模式，可清空关键词或切换「全部模式」。</p>
          ) : (
            <div className="incarnon-guide-list">
              {filteredModes.map(mode => (
                <article
                  key={mode.id}
                  className="incarnon-guide-card game-mode-card"
                  data-testid={`game-mode-card:${mode.id}`}
                >
                  <div className="console-card-head" style={{marginBottom: 4}}>
                    <div>
                      <p className="eyebrow">🧭 {mode.tier} · {mode.nameEn}</p>
                      <h4>{mode.nameZh}</h4>
                    </div>
                    <a href={mode.sourceUrl} target="_blank" rel="noreferrer">
                      官方 Wiki ↗
                    </a>
                  </div>

                  <div className="incarnon-meta-lines">
                    <p>
                      <b>解锁与入口：</b>
                      {mode.unlockHint}
                    </p>
                    <p>
                      <b>核心玩法：</b>
                      {mode.gameplay}
                    </p>
                    <p>
                      <b>任务构成与轮次：</b>
                      {mode.missionStructure}
                    </p>
                  </div>

                  <div className="incarnon-evo-box">
                    <strong>🎁 核心必刷奖励</strong>
                    <ul>
                      {mode.rewards.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="weapon-variants-box">
                    <strong>🛡 推荐主流战甲（点击直看战甲配卡与适配武器）</strong>
                    <ul>
                      {mode.recommendedWarframes.map(pick => (
                        <li key={pick.warframeEn}>
                          <div className="weapon-variant-head">
                            <span className="variant-tag is-prime">{pick.role}</span>
                            <b>
                              {pick.warframeZh}（{pick.warframeEn}）
                            </b>
                            <button
                              type="button"
                              className="variant-jump-btn"
                              onClick={() => jumpToWarframe(pick.warframeEn)}
                              data-testid={`mode-wf-jump:${mode.id}:${pick.warframeEn}`}
                            >
                              看战甲配卡 ↗
                            </button>
                          </div>
                          <small>{pick.reason}</small>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <p className="microcopy">
                    <b>💡 实战贴士：</b>
                    {mode.tips}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
      {subtab === 'companions' && <CompanionVehiclePanel onLookupWiki={onLookupWiki} />}
      {subtab === 'workshop' && <BuildWorkshopPanel />}
    </section>
  );
}
