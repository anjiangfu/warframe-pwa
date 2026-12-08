import {useMemo,useState} from 'react';
import {
  WEAPON_KEEP_CATALOG,
  evaluateWeaponKeep,
  getKeepReferenceRows,
  type KeepFilterGroup,
} from '../domain/weapon-keep';

interface Props {
  onLookupWeapon?: (query: string) => void;
}

const GROUP_TABS: {id: KeepFilterGroup; label: string}[] = [
  {id: 'all', label: '全部红线武器'},
  {id: 'ingredients', label: `⛔ 合成前置 (${WEAPON_KEEP_CATALOG.ingredients.length})`},
  {id: 'questOrRare', label: `⛔ 剧情/难重获 (${WEAPON_KEEP_CATALOG.questOrRare.length})`},
  {id: 'incarnons', label: `⚡ 灵化之源 (${WEAPON_KEEP_CATALOG.incarnons.length})`},
];

export function WeaponKeepPanel({onLookupWeapon}: Props) {
  const [checkInput, setCheckInput] = useState('');
  const [group, setGroup] = useState<KeepFilterGroup>('all');

  const quickEval = useMemo(() => {
    const trimmed = checkInput.trim();
    if (!trimmed) return null;
    return evaluateWeaponKeep(trimmed, trimmed);
  }, [checkInput]);

  const rows = useMemo(() => getKeepReferenceRows(checkInput, group), [checkInput, group]);

  return (
    <section className="panel weapon-keep-panel" aria-label="武器清仓防误卖核查" data-testid="weapon-keep-panel">
      <div className="console-card-head">
        <div>
          <p className="eyebrow">ARSENAL CLEANUP · 武器清仓防误卖核查</p>
          <h3>武器哪些能卖 / 哪些必留</h3>
          <p className="microcopy">{WEAPON_KEEP_CATALOG.note}</p>
        </div>
        <a
          className="candidate-ext-link"
          href={WEAPON_KEEP_CATALOG.sourceUrl}
          target="_blank"
          rel="noreferrer"
        >
          官方合成前置总表 Wiki ↗
        </a>
      </div>

      <div className="helminth-controls">
        <input
          type="search"
          aria-label="输入仓库武器名核查能否出售"
          placeholder="输入你军械库里的武器名（中英文均可，如：断骨剑、拉特昂、螺钉手枪、Braton）…"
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

      <div className="helminth-grid">
        {rows.length === 0 ? (
          <p className="microcopy">
            红线留存表中未匹配到「{checkInput.trim()}」（参见上方清仓建议卡片，并建议确认水满 30 级后再出售）。
          </p>
        ) : (
          rows.map(row => (
            <article key={row.id} className="helminth-card" data-testid={'keep-row:' + row.id}>
              <div className="candidate-tags">
                <span className={row.group === 'incarnons' ? 'tag-focus' : 'tag-elig missing-prereq'}>
                  {row.groupLabel}
                </span>
              </div>
              <h4>
                {row.nameZh}（{row.english}）
              </h4>
              <p>{row.detail}</p>
              {onLookupWeapon && (
                <div className="candidate-actions">
                  <button type="button" onClick={() => onLookupWeapon(row.english)}>
                    查获取与制作材料 ⌕
                  </button>
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}
