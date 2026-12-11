import {useEffect,useMemo,useState} from 'react';
import {
  buildWeaponArsenalLoadouts,
  type ArsenalSlotKey,
} from '../domain/arsenal-loadouts';
import {analyzeWeaponBuildProfile} from '../domain/build-theory';
import {INCARNON_SLOT_LABELS} from '../domain/incarnon-guides';
import {
  computeRecommendedRivenTargets,
  type RivenRollLayout,
} from '../domain/riven-targets';
import {findSynergisticWarframesForWeapon} from '../domain/warframe-builds';
import {
  WEAPON_BUILD_META,
  type WeaponBuildGuide,
  type WeaponVariantItem,
} from '../domain/weapon-builds';
import {evaluateWeaponKeep} from '../domain/weapon-keep';

interface Props {
  guide: WeaponBuildGuide;
  compact?: boolean;
  liveOmegaAttenuation?: number | null;
  liveDisposition?: number | null;
  onLookupWeapon?: (query: string) => void;
  onOpenRiven?: (weaponEnglish: string, slot: WeaponBuildGuide['slot']) => void;
  onOpenWarframe?: (warframeEnglish: string) => void;
}

const STAR_DISPOSITION_PRESETS: Array<{label: string; value: number}> = [
  {label: '1★ 0.60', value: 0.6},
  {label: '2★ 0.80', value: 0.8},
  {label: '3★ 1.00', value: 1.0},
  {label: '4★ 1.20', value: 1.2},
  {label: '5★ 1.40', value: 1.4},
];

function archetypeEyebrow(guide: WeaponBuildGuide): string {
  const slotZh = INCARNON_SLOT_LABELS[guide.slot];
  if (guide.isInferred) return `📐 通用面板推演配卡 · ${slotZh}`;
  switch (guide.archetype) {
    case 'prime':
      return `👑 P 版优先 · ${slotZh} · ${guide.weaponClass}`;
    case 'adversary':
      return `☢ 赤毒/信条/终幕 · ${slotZh} · ${guide.weaponClass}`;
    case 'incarnon':
      return `⚡ 灵化之源 · ${slotZh} · ${guide.weaponClass}`;
    default:
      return `★ 特色强力武器 · ${slotZh} · ${guide.weaponClass}`;
  }
}

function variantBadgeClass(tier: WeaponVariantItem['tier']): string {
  if (tier === 'prime') return 'variant-tag is-prime';
  if (tier === 'adversary') return 'variant-tag is-adversary';
  if (tier === 'special') return 'variant-tag is-special';
  return 'variant-tag';
}

function extractZhLookupName(rawName: string | undefined, fallbackZh: string): string {
  const candidate = (rawName ?? '').split(/[（(]/)[0]?.trim();
  const base = candidate || fallbackZh;
  return base.replace(/[·・]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function WeaponBuildCard({
  guide,
  compact = false,
  liveOmegaAttenuation = null,
  liveDisposition = null,
  onLookupWeapon,
  onOpenRiven,
  onOpenWarframe,
}: Props) {
  const loadouts = useMemo(() => buildWeaponArsenalLoadouts(guide), [guide]);
  const [activeSlot, setActiveSlot] = useState<ArsenalSlotKey>('A');
  const [rivenLayout, setRivenLayout] = useState<RivenRollLayout>('3+1');
  const [customDisp, setCustomDisp] = useState<number | null>(null);
  const [dispInput, setDispInput] = useState<string>('');

  useEffect(() => {
    setActiveSlot('A');
    setCustomDisp(null);
    setDispInput('');
  }, [guide.id, liveOmegaAttenuation]);

  const activeLoadout = loadouts.find(l => l.slot === activeSlot) ?? loadouts[0];

  const testId = !compact
    ? 'wiki-incarnon-guide-card'
    : guide.id.startsWith('incarnon:')
      ? `incarnon-guide-card:${guide.id}`
      : `weapon-build-card:${guide.id}`;
  const synergyWarframes = findSynergisticWarframesForWeapon(guide.nameZh, guide.english, guide.slot);
  const profileAnalysis = analyzeWeaponBuildProfile(guide);
  const keepHint = useMemo(() => {
    if (!compact) return null;
    const ev = evaluateWeaponKeep(guide.nameZh, guide.english, {
      isPrime: guide.archetype === 'prime',
    });
    const shortReason = ev.reasons[0] ?? ev.headline;
    return {verdict: ev.verdict, badge: ev.badge, shortReason};
  }, [compact, guide.nameZh, guide.english, guide.archetype]);

  const rivenPlan = useMemo(
    () =>
      computeRecommendedRivenTargets({
        guide,
        rollLayout: rivenLayout,
        liveOmegaAttenuation,
        liveDisposition,
        customDisposition: customDisp,
      }),
    [guide, rivenLayout, liveOmegaAttenuation, liveDisposition, customDisp],
  );

  return (
    <article
      className={`incarnon-guide-card ${guide.isInferred ? 'is-inferred' : ''}`}
      data-testid={testId}
    >
      <div className="console-card-head" style={{marginBottom: 4}}>
        <div>
          <p className="eyebrow">{archetypeEyebrow(guide)}</p>
          <div className="weapon-title-row">
            <h4>
              {guide.nameZh}
              {guide.english && guide.english !== guide.nameZh ? `（${guide.english}）` : ''}
            </h4>
            {keepHint && (
              <span
                className={`keep-inline-pill verdict-${keepHint.verdict}`}
                title={keepHint.shortReason}
                data-testid="weapon-keep-inline-pill"
              >
                {keepHint.badge}
              </span>
            )}
          </div>
        </div>
        <div className="wiki-detail-actions">
          {onLookupWeapon && (
            <button
              type="button"
              onClick={() => onLookupWeapon(extractZhLookupName(guide.variants[0]?.name, guide.nameZh))}
              data-testid="weapon-lookup-drops-btn"
            >
              查材料与掉落 ⌕
            </button>
          )}
          {onOpenRiven && (
            <button type="button" onClick={() => onOpenRiven(guide.english, guide.slot)}>
              紫卡鉴别 ↗
            </button>
          )}
        </div>
      </div>

      <div className="candidate-tags" style={{marginBottom: 6}}>
        {guide.scenarios.map(sc => (
          <span key={sc} className="tag-focus">
            适用：{sc}
          </span>
        ))}
        {guide.progenitorElement && (
          <span className="variant-tag is-adversary">基因：{guide.progenitorElement}</span>
        )}
        {guide.isInferred && <span className="tag-pref">面板自动推演</span>}
      </div>

      {/* In-game Arsenal Config A / B / C Switcher */}
      <div className="arsenal-panel" data-testid="weapon-arsenal-panel">
        <div className="arsenal-config-bar" role="tablist" aria-label="切换武器配卡配置槽">
          {loadouts.map(cfg => (
            <button
              key={cfg.slot}
              type="button"
              role="tab"
              aria-selected={activeLoadout.slot === cfg.slot}
              className={activeLoadout.slot === cfg.slot ? 'arsenal-tab is-active' : 'arsenal-tab'}
              onClick={() => setActiveSlot(cfg.slot)}
              data-testid={`arsenal-config-${cfg.slot}`}
            >
              <span className="arsenal-slot-letter">{cfg.slot}</span>
              <span>{cfg.shortLabel.replace(/^配置 [A-C]\s*·\s*/, '')}</span>
            </button>
          ))}
        </div>

        <div className="arsenal-active-meta">
          <span className={`element-pill tone-${activeLoadout.elementTone}`} data-testid="arsenal-element-badge">
            {activeLoadout.elementBadge}
          </span>
          <span className="arsenal-usage-pill">{activeLoadout.usageBadge}</span>
          <span className="arsenal-summary-line">{activeLoadout.summary}</span>
        </div>

        <div className="arsenal-mod-grid" data-testid="arsenal-mod-grid">
          {activeLoadout.mods.map((slot, idx) => (
            <div key={`${activeLoadout.slot}-${slot.name}-${idx}`} className={`arsenal-mod-slot kind-${slot.kind}`}>
              <span className="mod-slot-idx">{idx + 1}</span>
              <strong className="mod-slot-name">{slot.name}</strong>
              {slot.sub && <small className="mod-slot-sub">{slot.sub}</small>}
            </div>
          ))}
        </div>

        <div className="arsenal-arcane-bar">
          <div className="arsenal-arcane-slot" data-testid="arsenal-arcane-slot">
            <small>赋能槽</small>
            <b>✨ {activeLoadout.arcane}</b>
          </div>
          {activeLoadout.exilus && (
            <div className="arsenal-arcane-slot is-exilus">
              <small>特殊功能槽</small>
              <b>⚙ {activeLoadout.exilus}</b>
            </div>
          )}
          <div className="arsenal-arcane-slot is-riven">
            <small>紫卡洗词</small>
            <b>💎 {guide.rivenPriority}</b>
          </div>
        </div>
      </div>

      <p className="incarnon-summary" style={{marginTop: 6}}>{guide.scenarioSummary}</p>

      <div className="incarnon-meta-lines">
        <p>
          <b>推荐投入版本：</b>
          {guide.recommendedVariant}
        </p>
        <p>
          <b>获取途径：</b>
          {guide.obtainHint}
        </p>
      </div>

      {guide.evolutions && guide.evolutions.length > 0 && (
        <div className="incarnon-evo-box">
          <strong>
            ⚡ 灵化进化 4 档参考（对照官方 Wiki{guide.unverified ? ' · 部分待核验' : ''}）
          </strong>
          <ul>
            {guide.evolutions.map(evo => (
              <li key={evo.tier}>
                <b>{evo.tier}：</b>
                <span className="incarnon-evo-pick">{evo.pick}</span>
                <small> — {evo.reason}</small>
              </li>
            ))}
          </ul>
        </div>
      )}

      {guide.variants.length > 0 && (
        <div className="weapon-variants-box" data-testid="weapon-variants-box">
          <strong>版本选择与多版本对比（有 P 版优先推 P 版）</strong>
          <ul>
            {guide.variants.map((v, i) => (
              <li key={v.name + i}>
                <div className="weapon-variant-head">
                  <span className={variantBadgeClass(v.tier)}>{v.tag}</span>
                  <b>{v.name}</b>
                  {onLookupWeapon && (
                    <button
                      type="button"
                      className="variant-jump-btn"
                      onClick={() => onLookupWeapon(extractZhLookupName(v.name, guide.nameZh))}
                    >
                      查此版本 ⌕
                    </button>
                  )}
                </div>
                <small>{v.note}</small>
              </li>
            ))}
          </ul>
        </div>
      )}

      {rivenPlan.supported && (
        <div className="riven-target-box" data-testid="weapon-riven-targets">
          <div className="console-card-head">
            <strong>
              💎 紫卡推荐词条数值（满级 8 级 · {rivenPlan.rollLayout === '3+1' ? '3正1负' : '2正1负'} · 倾向{' '}
              {rivenPlan.dispositionValue.toFixed(2)}x）
            </strong>
            <div className="ws-fissure-filters" role="group" aria-label="切换紫卡正负结构">
              <button
                type="button"
                aria-pressed={rivenLayout === '3+1'}
                onClick={() => setRivenLayout('3+1')}
                data-testid="riven-target-3p1"
              >
                3正1负
              </button>
              <button
                type="button"
                aria-pressed={rivenLayout === '2+1'}
                onClick={() => setRivenLayout('2+1')}
                data-testid="riven-target-2p1"
              >
                2正1负
              </button>
            </div>
          </div>

          <small className="riven-target-note">{rivenPlan.dispositionNote}</small>

          <div className="riven-disp-bar">
            {liveOmegaAttenuation !== null && customDisp !== null && (
              <button
                type="button"
                onClick={() => {
                  setCustomDisp(null);
                  setDispInput('');
                }}
              >
                恢复实测 {liveOmegaAttenuation.toFixed(2)}x
              </button>
            )}
            {STAR_DISPOSITION_PRESETS.map(p => (
              <button
                key={p.label}
                type="button"
                aria-pressed={
                  customDisp !== null
                    ? Math.abs(customDisp - p.value) < 0.01
                    : liveOmegaAttenuation === null && Math.abs(rivenPlan.dispositionValue - p.value) < 0.01
                }
                onClick={() => {
                  setCustomDisp(p.value);
                  setDispInput(p.value.toFixed(2));
                }}
                data-testid={`riven-disp-preset-${p.value}`}
              >
                {p.label}
              </button>
            ))}
            <input
              type="number"
              step="0.05"
              min="0.5"
              max="1.55"
              aria-label="自定义裂罅倾向系数"
              placeholder="自填倾向如 1.25"
              value={dispInput}
              onChange={e => {
                const raw = e.target.value;
                setDispInput(raw);
                const parsed = Number(raw);
                if (raw.trim() && Number.isFinite(parsed) && parsed >= 0.4 && parsed <= 1.7) {
                  setCustomDisp(parsed);
                } else if (!raw.trim()) {
                  setCustomDisp(null);
                }
              }}
              className="riven-disp-input"
              data-testid="riven-disp-custom-input"
            />
          </div>

          <ul className="riven-target-list">
            {rivenPlan.positives.map(row => (
              <li key={row.statId}>
                <span className="riven-target-stat">{row.labelZh}</span>
                <span className="riven-target-range">
                  区间 {row.minFormatted} ~ {row.maxFormatted}
                </span>
                <span className="riven-target-good">高Roll建议 ≥ {row.goodFormatted}</span>
              </li>
            ))}
            {rivenPlan.recommendedNegative && (
              <li className="is-negative">
                <span className="riven-target-stat">
                  推荐负词：{rivenPlan.recommendedNegative.labelZh}
                </span>
                <span className="riven-target-range">
                  区间 {rivenPlan.recommendedNegative.minFormatted} ~ {rivenPlan.recommendedNegative.maxFormatted}
                </span>
                <span className="riven-target-good">
                  均值 {rivenPlan.recommendedNegative.goodFormatted}
                </span>
              </li>
            )}
          </ul>
        </div>
      )}

      <div className="build-explain-box" data-testid="weapon-build-explanation">
        <strong>🧪 配卡解析 · {profileAnalysis.usageTier}</strong>
        <p>
          <b>元素逻辑：</b>
          {profileAnalysis.elementChoice}
        </p>
        <p>
          <b>是否需要专门配战甲：</b>
          {profileAnalysis.dedicatedPairVerdict}
        </p>
      </div>

      {synergyWarframes.length > 0 && (
        <div className="weapon-variants-box" data-testid="weapon-synergy-warframes">
          <strong>🧬 适配枪架 / 刀架战甲（点击直看战甲配卡）</strong>
          <ul>
            {synergyWarframes.map(wf => (
              <li key={wf.warframeId}>
                <div className="weapon-variant-head">
                  <span className={wf.isSpecific ? 'variant-tag is-prime' : 'variant-tag is-special'}>
                    {wf.isSpecific ? '★ 绝配战甲' : guide.slot === 'melee' ? '通用刀架' : '通用枪架'}
                  </span>
                  <b>
                    {wf.warframeZh}（{wf.warframeEn}）
                  </b>
                  {onOpenWarframe && (
                    <button
                      type="button"
                      className="variant-jump-btn"
                      onClick={() => onOpenWarframe(wf.warframeEn)}
                    >
                      看战甲配卡 ↗
                    </button>
                  )}
                </div>
                <small>{wf.reason}</small>
              </li>
            ))}
          </ul>
        </div>
      )}

      <small className="microcopy">
        {guide.isInferred ? (
          <>
            由 WFCD 实时面板与官方同族变体表推演 ·{' '}
            <a href={guide.sourceUrl} target="_blank" rel="noreferrer">
              官方 Wiki 核对 ↗
            </a>
          </>
        ) : (
          <>
            版本核验：{WEAPON_BUILD_META.checkedAt} ·{' '}
            <a href={guide.sourceUrl} target="_blank" rel="noreferrer">
              官方 Wiki ↗
            </a>
          </>
        )}
      </small>
    </article>
  );
}
