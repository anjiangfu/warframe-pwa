import {useEffect,useMemo,useState} from 'react';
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
  if (guide.isInferred) return `📐 通用面板推演配卡 & 版本建议 · ${slotZh}`;
  switch (guide.archetype) {
    case 'prime':
      return `👑 P 版优先配卡指南 · ${slotZh} · ${guide.weaponClass}`;
    case 'adversary':
      return `☢ 赤毒/信条/终幕配卡指南 · ${slotZh} · ${guide.weaponClass}`;
    case 'incarnon':
      return `⚡ 灵化之源进化 & 配卡指南 · ${slotZh} · ${guide.weaponClass}`;
    default:
      return `★ 强力特色武器配卡指南 · ${slotZh} · ${guide.weaponClass}`;
  }
}

function variantBadgeClass(tier: WeaponVariantItem['tier']): string {
  if (tier === 'prime') return 'variant-tag is-prime';
  if (tier === 'adversary') return 'variant-tag is-adversary';
  if (tier === 'special') return 'variant-tag is-special';
  return 'variant-tag';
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
  const [rivenLayout, setRivenLayout] = useState<RivenRollLayout>('3+1');
  const [customDisp, setCustomDisp] = useState<number | null>(null);
  const [dispInput, setDispInput] = useState<string>('');

  useEffect(() => {
    setCustomDisp(null);
    setDispInput('');
  }, [guide.id, liveOmegaAttenuation]);

  const testId = !compact
    ? 'wiki-incarnon-guide-card'
    : guide.id.startsWith('incarnon:')
      ? `incarnon-guide-card:${guide.id}`
      : `weapon-build-card:${guide.id}`;
  const synergyWarframes = findSynergisticWarframesForWeapon(guide.nameZh, guide.english, guide.slot);
  const profileAnalysis = analyzeWeaponBuildProfile(guide);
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
          <h4>
            {guide.nameZh}
            {guide.english && guide.english !== guide.nameZh ? `（${guide.english}）` : ''}
          </h4>
        </div>
        <div className="wiki-detail-actions">
          {onLookupWeapon && (
            <button
              type="button"
              onClick={() => onLookupWeapon(guide.variants[0]?.english ?? guide.english)}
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

      <div className="candidate-tags" style={{marginBottom: 4}}>
        {guide.scenarios.map(sc => (
          <span key={sc} className="tag-focus">
            适用：{sc}
          </span>
        ))}
        {guide.isInferred && <span className="tag-pref">面板自动推演</span>}
      </div>

      <p className="incarnon-summary">{guide.scenarioSummary}</p>

      <div className="incarnon-meta-lines">
        <p>
          <b>推荐投入版本：</b>
          {guide.recommendedVariant}
        </p>
        {guide.progenitorElement && (
          <p>
            <b>推荐基因元素（玄骸/姐妹/终幕）：</b>
            {guide.progenitorElement}
          </p>
        )}
        <p>
          <b>获取途径：</b>
          {guide.obtainHint}
        </p>
      </div>

      {guide.variants.length > 0 && (
        <div className="weapon-variants-box" data-testid="weapon-variants-box">
          <strong>版本选择与多版本对比（有 P 版优先推 P 版）</strong>
          <ul>
            {guide.variants.map((v, i) => (
              <li key={v.name + i}>
                <div className="weapon-variant-head">
                  <span className={variantBadgeClass(v.tier)}>{v.tag}</span>
                  <b>{v.name}</b>
                  {onLookupWeapon && v.english && (
                    <button
                      type="button"
                      className="variant-jump-btn"
                      onClick={() => onLookupWeapon(v.english!)}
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

      {guide.evolutions && guide.evolutions.length > 0 && (
        <div className="incarnon-evo-box">
          <strong>
            灵化进化参考（进化条目对照官方 Wiki{guide.unverified ? ' · 部分待核验' : ''}）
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

      <div className="incarnon-build-box">
        <p>
          <b>{guide.isInferred ? '通用配卡方向：' : '主流配卡流派：'}</b>
          {guide.buildDirection}
        </p>
        <div className="chips" style={{margin: '6px 0'}}>
          {guide.coreMods.map(mod => (
            <span key={mod}>{mod}</span>
          ))}
        </div>
        <p>
          <b>推荐赋能：</b>
          {guide.arcane}
        </p>
        <p>
          <b>紫卡洗词方向：</b>
          {guide.rivenPriority}
        </p>
      </div>

      {rivenPlan.supported && (
        <div className="riven-target-box" data-testid="weapon-riven-targets">
          <div className="console-card-head">
            <strong>
              💎 紫卡推荐词条数值参考（满级 8 级 · {rivenPlan.rollLayout === '3+1' ? '3正1负' : '2正1负'} · 倾向{' '}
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

          <small className="microcopy">
            注：普通版与 Prime/赤毒/信条变体倾向不同，且 DE 每约 3 个月随新 Prime 调整裂罅倾向；本区间按当前倾向系数套用官方公式实时重算。
          </small>
        </div>
      )}

      <div className="build-explain-box" data-testid="weapon-build-explanation">
        <strong>🧪 配卡解析 · {profileAnalysis.usageTier}</strong>
        <p>
          <b>元素逻辑：</b>
          {profileAnalysis.elementChoice}
        </p>
        <p>
          <b>日常 vs 攻坚微调：</b>
          {profileAnalysis.dailyVsEndgame}
        </p>
        <p>
          <b>是否需要专门配战甲：</b>
          {profileAnalysis.dedicatedPairVerdict}
        </p>
      </div>

      {synergyWarframes.length > 0 && (
        <div className="weapon-variants-box" data-testid="weapon-synergy-warframes">
          <strong>
            🧬 适配枪架 / 刀架战甲（点击直看战甲配卡）
          </strong>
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
              查看官方 Wiki 核对细节 ↗
            </a>
            （如有专属集团卡或特殊机制，建议结合 B站/Overframe 微调）
          </>
        ) : (
          <>
            版本核验：{WEAPON_BUILD_META.checkedAt} ·{' '}
            <a href={guide.sourceUrl} target="_blank" rel="noreferrer">
              官方 Wiki 页面 ↗
            </a>
            （配卡与赋能属社区主流参考，具体极化可按战甲与手感灵活替换）
          </>
        )}
      </small>
    </article>
  );
}
