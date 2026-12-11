import {INCARNON_GUIDE_META,INCARNON_SLOT_LABELS,type IncarnonWeaponGuide} from '../domain/incarnon-guides';

interface Props {
  guide: IncarnonWeaponGuide;
  compact?: boolean;
  onLookupWeapon?: (query: string) => void;
  onOpenRiven?: (weaponEnglish: string, slot: IncarnonWeaponGuide['slot']) => void;
}

export function IncarnonGuideCard({guide, compact = false, onLookupWeapon, onOpenRiven}: Props) {
  return (
    <article
      className="incarnon-guide-card"
      data-testid={compact ? `incarnon-guide-card:${guide.id}` : 'wiki-incarnon-guide-card'}
    >
      <div className="console-card-head" style={{marginBottom: 8}}>
        <div>
          <p className="eyebrow">
            ⚡ 灵化之源进化 &amp; 配卡场景 · {INCARNON_SLOT_LABELS[guide.slot]}
          </p>
          <h4>
            {guide.nameZh}（{guide.english}）
          </h4>
        </div>
        <div className="wiki-detail-actions">
          {onLookupWeapon && (
            <button type="button" onClick={() => onLookupWeapon(guide.english)}>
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

      <div className="candidate-tags" style={{marginBottom: 8}}>
        {guide.scenarios.map(sc => (
          <span key={sc} className="tag-focus">
            适用：{sc}
          </span>
        ))}
      </div>

      <p className="incarnon-summary">{guide.scenarioSummary}</p>

      <div className="incarnon-meta-lines">
        <p>
          <b>推荐载体：</b>
          {guide.recommendedVariant}
        </p>
        <p>
          <b>灵化获取：</b>
          {guide.obtainHint}
        </p>
      </div>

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

      <div className="incarnon-build-box">
        <p>
          <b>社区主流配卡流派：</b>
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

      <small className="microcopy">
        进化条目核验日期：{INCARNON_GUIDE_META.checkedAt} ·{' '}
        <a href={guide.sourceUrl} target="_blank" rel="noreferrer">
          官方 Wiki 进化页 ↗
        </a>
        （配卡与场景属社区参考方案，具体极化与译名请以游戏内为准）
      </small>
    </article>
  );
}
