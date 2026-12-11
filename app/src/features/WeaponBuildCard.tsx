import {analyzeWeaponBuildProfile} from '../domain/build-theory';
import {INCARNON_SLOT_LABELS} from '../domain/incarnon-guides';
import {findSynergisticWarframesForWeapon} from '../domain/warframe-builds';
import {
  WEAPON_BUILD_META,
  type WeaponBuildGuide,
  type WeaponVariantItem,
} from '../domain/weapon-builds';

interface Props {
  guide: WeaponBuildGuide;
  compact?: boolean;
  onLookupWeapon?: (query: string) => void;
  onOpenRiven?: (weaponEnglish: string, slot: WeaponBuildGuide['slot']) => void;
  onOpenWarframe?: (warframeEnglish: string) => void;
}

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
  onLookupWeapon,
  onOpenRiven,
  onOpenWarframe,
}: Props) {
  const testId = !compact
    ? 'wiki-incarnon-guide-card'
    : guide.id.startsWith('incarnon:')
      ? `incarnon-guide-card:${guide.id}`
      : `weapon-build-card:${guide.id}`;
  const synergyWarframes = findSynergisticWarframesForWeapon(guide.nameZh, guide.english, guide.slot);
  const profileAnalysis = analyzeWeaponBuildProfile(guide);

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
