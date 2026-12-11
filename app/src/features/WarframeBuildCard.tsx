import {useEffect,useMemo,useState} from 'react';
import {
  buildWarframeArsenalLoadouts,
  type ArsenalSlotKey,
} from '../domain/arsenal-loadouts';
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
  const loadouts = useMemo(() => buildWarframeArsenalLoadouts(guide), [guide]);
  const [activeSlot, setActiveSlot] = useState<ArsenalSlotKey>('A');

  useEffect(() => {
    setActiveSlot('A');
  }, [guide.id]);

  const activeLoadout = loadouts.find(l => l.slot === activeSlot) ?? loadouts[0];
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
              <small className="wf-aliases"> 别名：{guide.aliases.slice(0, 2).join(' / ')}</small>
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

      <div className="candidate-tags" style={{marginBottom: 6}}>
        {guide.roles.map(role => (
          <span
            key={role}
            className={role === '枪架' || role === '刀架' ? 'variant-tag is-prime' : 'tag-focus'}
          >
            {role}
          </span>
        ))}
        <span className="arsenal-usage-pill">{guide.recommendedVariant.split('（')[0]}</span>
      </div>

      {/* In-game Warframe Arsenal Config A / B / C Switcher */}
      <div className="arsenal-panel is-warframe" data-testid="warframe-arsenal-panel">
        <div className="arsenal-config-bar" role="tablist" aria-label="切换战甲配卡配置槽">
          {loadouts.map(cfg => (
            <button
              key={cfg.slot}
              type="button"
              role="tab"
              aria-selected={activeLoadout.slot === cfg.slot}
              className={activeLoadout.slot === cfg.slot ? 'arsenal-tab is-active' : 'arsenal-tab'}
              onClick={() => setActiveSlot(cfg.slot)}
              data-testid={`wf-config-${cfg.slot}`}
            >
              <span className="arsenal-slot-letter">{cfg.slot}</span>
              <span>{cfg.shortLabel.replace(/^配置 [A-C]\s*·\s*/, '')}</span>
            </button>
          ))}
        </div>

        <div className="arsenal-active-meta">
          <span className={`element-pill wf-tone-${activeLoadout.tone}`} data-testid="wf-role-badge">
            {activeLoadout.roleBadge}
          </span>
          <span className="arsenal-aura-pill">光环：{activeLoadout.aura}</span>
          <div className="wf-stat-pills">
            {activeLoadout.stats.map(st => (
              <span key={st.label} className={`wf-stat-pill accent-${st.accent ?? 'mid'}`}>
                {st.label} {st.value}
              </span>
            ))}
          </div>
        </div>

        <p className="arsenal-summary-block">{activeLoadout.summary}</p>

        <div className="arsenal-mod-grid" data-testid="wf-mod-grid">
          {activeLoadout.mods.map((slot, idx) => (
            <div key={`${activeLoadout.slot}-${slot.name}-${idx}`} className={`arsenal-mod-slot kind-${slot.kind}`}>
              <span className="mod-slot-idx">{idx + 1}</span>
              <strong className="mod-slot-name">{slot.name}</strong>
              {slot.sub && <small className="mod-slot-sub">{slot.sub}</small>}
            </div>
          ))}
        </div>

        <div className="arsenal-arcane-bar">
          <div className="arsenal-arcane-slot">
            <small>赋能槽 1</small>
            <b>✨ {activeLoadout.arcanes[0]}</b>
          </div>
          <div className="arsenal-arcane-slot">
            <small>赋能槽 2</small>
            <b>✨ {activeLoadout.arcanes[1]}</b>
          </div>
          <div className="arsenal-arcane-slot is-helminth">
            <small>大嘴移植（Helminth）</small>
            <b>🧬 {activeLoadout.helminth}</b>
          </div>
          <div className="arsenal-arcane-slot is-shards">
            <small>执刑官源力石</small>
            <b>💎 {activeLoadout.shards}</b>
          </div>
        </div>
      </div>

      <div className="build-explain-box" data-testid="warframe-profile-split">
        <strong>⚖️ 是否需要分开配多套 / 专配建议</strong>
        <p>{profileSplit.dedicatedSlotAdvice}</p>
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
      </small>
    </article>
  );
}
