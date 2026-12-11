import {analyzeWarframeProfiles} from '../domain/build-theory';
import {WARFRAME_BUILD_META,type WarframeBuildGuide} from '../domain/warframe-builds';

interface Props {
  guide: WarframeBuildGuide;
  compact?: boolean;
  onLookupWarframe?: (query: string) => void;
  onLookupWeapon?: (query: string) => void;
  onOpenMode?: (modeQuery: string) => void;
}

export function WarframeBuildCard({
  guide,
  compact = false,
  onLookupWarframe,
  onLookupWeapon,
  onOpenMode,
}: Props) {
  const profileSplit = analyzeWarframeProfiles(guide);
  return (
    <article
      className="incarnon-guide-card warframe-build-card"
      data-testid={compact ? `warframe-build-card:${guide.id}` : 'wiki-warframe-build-card'}
    >
      <div className="console-card-head" style={{marginBottom: 4}}>
        <div>
          <p className="eyebrow">🛡 战甲配卡与定位 · {guide.platformType}</p>
          <h4>
            {guide.nameZh}（{guide.english}）
            {guide.aliases.length > 0 && (
              <small className="wf-aliases"> 俗称：{guide.aliases.slice(0, 3).join(' / ')}</small>
            )}
          </h4>
        </div>
        {onLookupWarframe && (
          <div className="wiki-detail-actions">
            <button type="button" onClick={() => onLookupWarframe(guide.english)}>
              查部件与获取 ⌕
            </button>
          </div>
        )}
      </div>

      <div className="candidate-tags" style={{marginBottom: 4}}>
        {guide.roles.map(role => (
          <span
            key={role}
            className={role === '枪架' || role === '刀架' ? 'variant-tag is-prime' : 'tag-focus'}
          >
            {role}
          </span>
        ))}
      </div>

      <div className="incarnon-meta-lines">
        <p>
          <b>推荐版本：</b>
          {guide.recommendedVariant}
        </p>
        <p>
          <b>属性侧重：</b>
          {guide.statPriority}
        </p>
      </div>

      <div className="incarnon-build-box">
        <p>
          <b>主流配卡思路：</b>
          {guide.buildDirection}
        </p>
        <div className="chips" style={{margin: '6px 0'}}>
          {guide.coreMods.map(mod => (
            <span key={mod}>{mod}</span>
          ))}
        </div>
        <p>
          <b>推荐赋能：</b>
          {guide.arcanes}
        </p>
        <p>
          <b>大嘴（Helminth）移植建议：</b>
          {guide.helminth}
        </p>
        <p>
          <b>执刑官源力石建议：</b>
          {guide.archonShards}
        </p>
      </div>

      <div className="build-explain-box" data-testid="warframe-profile-split">
        <strong>⚖️ 日常 / 攻坚 / 枪刀架分流与专配建议</strong>
        <p>{profileSplit.dailyConfig}</p>
        <p>{profileSplit.endgameConfig}</p>
        {profileSplit.platformConfig && <p>{profileSplit.platformConfig}</p>}
        <p>
          <b>专配结论：</b>
          {profileSplit.dedicatedSlotAdvice}
        </p>
      </div>

      {guide.recommendedWeapons.length > 0 && (
        <div className="weapon-variants-box" data-testid="wf-synergy-weapons">
          <strong>🎯 适配武器推荐（枪架 / 刀架联动 · 点击直查武器配卡）</strong>
          <ul>
            {guide.recommendedWeapons.map(w => (
              <li key={w.english}>
                <div className="weapon-variant-head">
                  <span className="variant-tag is-special">绝配武器</span>
                  <b>
                    {w.nameZh}（{w.english}）
                  </b>
                  {onLookupWeapon && (
                    <button
                      type="button"
                      className="variant-jump-btn"
                      onClick={() => onLookupWeapon(w.english)}
                    >
                      看武器配卡 ⌕
                    </button>
                  )}
                </div>
                <small>{w.reason}</small>
              </li>
            ))}
          </ul>
        </div>
      )}

      {guide.bestModes.length > 0 && (
        <div className="wf-modes-row">
          <small>擅长模式：</small>
          <div className="chips">
            {guide.bestModes.map(modeName =>
              onOpenMode ? (
                <button
                  key={modeName}
                  type="button"
                  onClick={() => onOpenMode(modeName)}
                >
                  🧭 {modeName}
                </button>
              ) : (
                <span key={modeName}>{modeName}</span>
              ),
            )}
          </div>
        </div>
      )}

      <small className="microcopy">
        核验日期：{WARFRAME_BUILD_META.checkedAt} ·{' '}
        <a href={guide.sourceUrl} target="_blank" rel="noreferrer">
          官方 Wiki 战甲页 ↗
        </a>
        （配卡与源力石属社区主流参考，请结合自身赋能与大嘴技能微调）
      </small>
    </article>
  );
}
