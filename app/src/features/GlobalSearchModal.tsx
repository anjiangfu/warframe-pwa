import {useEffect,useMemo,useRef,useState} from 'react';
import {filterCompanionVehicles} from '../domain/build-theory';
import {filterHelminthEntries} from '../domain/live-wiki';
import {filterGameModes,filterWarframeBuilds} from '../domain/warframe-builds';
import {filterWeaponBuildGuides} from '../domain/weapon-builds';
import type {WorldStateSnapshot} from '../domain/worldstate';
import type {BuildsHubTab} from './BuildsHubPage';

export type ModernSearchCategory = 'weapon' | 'warframe' | 'mode' | 'companion' | 'helminth' | 'worldstate';

export type ModernSearchTarget =
  | {page: 'builds'; tab: BuildsHubTab; query: string}
  | {page: 'wiki'; tab: 'helminth' | 'items'; query: string}
  | {page: 'console'};

interface SearchHit {
  uid: string;
  category: ModernSearchCategory;
  badge: string;
  title: string;
  subtitle: string;
  target: ModernSearchTarget;
}

const CAT_LABELS: Record<ModernSearchCategory, string> = {
  weapon: '⚔ 武器配卡',
  warframe: '🛡 战甲配卡',
  mode: '🧭 玩法模式',
  companion: '🐾 同伴/机甲',
  helminth: '🧬 大嘴移植',
  worldstate: '⏱ 世界状态',
};

const CATEGORIES: Array<ModernSearchCategory | 'all'> = [
  'all',
  'weapon',
  'warframe',
  'mode',
  'companion',
  'helminth',
  'worldstate',
];

const QUICK_TERMS = ['托里德', '毒妈', '库勒沃', '战刃', '鹦鹉螺', '仲裁', '虚空锐将'];

interface Props {
  open: boolean;
  worldState: WorldStateSnapshot | null;
  onClose: () => void;
  onSelect: (target: ModernSearchTarget) => void;
  onOpenWiki?: (query: string) => void;
}

export function GlobalSearchModal({open, worldState, onClose, onSelect, onOpenWiki}: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ModernSearchCategory | 'all'>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  const hits = useMemo<SearchHit[]>(() => {
    if (!open) return [];
    const q = query.trim();
    if (!q) return [];
    const out: SearchHit[] = [];

    if (category === 'all' || category === 'weapon') {
      for (const w of filterWeaponBuildGuides(q).slice(0, 10)) {
        out.push({
          uid: `w:${w.id}`,
          category: 'weapon',
          badge: w.weaponClass,
          title: `${w.nameZh}（${w.english}）`,
          subtitle: `${w.recommendedVariant} · ${w.buildDirection}`,
          target: {page: 'builds', tab: 'weapons', query: w.nameZh},
        });
      }
    }

    if (category === 'all' || category === 'warframe') {
      for (const wf of filterWarframeBuilds(q).slice(0, 8)) {
        out.push({
          uid: `wf:${wf.id}`,
          category: 'warframe',
          badge: wf.roles.slice(0, 2).join(' / '),
          title: `${wf.nameZh}（${wf.english}）`,
          subtitle: `${wf.platformType} · ${wf.recommendedVariant}`,
          target: {page: 'builds', tab: 'warframes', query: wf.english},
        });
      }
    }

    if (category === 'all' || category === 'mode') {
      for (const m of filterGameModes(q).slice(0, 6)) {
        out.push({
          uid: `m:${m.id}`,
          category: 'mode',
          badge: m.tier,
          title: m.nameZh,
          subtitle: m.rewards[0] ?? m.gameplay,
          target: {page: 'builds', tab: 'modes', query: m.nameZh.slice(0, 4)},
        });
      }
    }

    if (category === 'all' || category === 'companion') {
      for (const c of filterCompanionVehicles(q).slice(0, 6)) {
        out.push({
          uid: `c:${c.id}`,
          category: 'companion',
          badge: c.categoryZh,
          title: `${c.nameZh}（${c.english}）`,
          subtitle: c.role,
          target: {page: 'builds', tab: 'companions', query: c.nameZh},
        });
      }
    }

    if (category === 'all' || category === 'helminth') {
      for (const h of filterHelminthEntries(q, 'all').slice(0, 6)) {
        out.push({
          uid: `h:${h.id}`,
          category: 'helminth',
          badge: h.tags.join(' / '),
          title: `${h.abilityZh}（${h.abilityEn}）`,
          subtitle: `来源：${h.warframeZh}（${h.warframeEn}）· ${h.fitHint}`,
          target: {page: 'wiki', tab: 'helminth', query: h.abilityZh},
        });
      }
    }

    if ((category === 'all' || category === 'worldstate') && worldState) {
      const ql = q.toLowerCase();
      for (const cyc of worldState.cycles) {
        if (`${cyc.titleZh} ${cyc.stateLabel}`.toLowerCase().includes(ql)) {
          out.push({
            uid: `ws:cyc:${cyc.id}`,
            category: 'worldstate',
            badge: cyc.stateLabel,
            title: cyc.titleZh,
            subtitle: cyc.shortString ?? cyc.stateLabel,
            target: {page: 'console'},
          });
        }
      }
      for (const f of (worldState.fissures.allActive ?? worldState.fissures.highlights).slice(0, 12)) {
        if (`${f.tierZh} ${f.missionType} ${f.node}`.toLowerCase().includes(ql)) {
          out.push({
            uid: `ws:fis:${f.id}`,
            category: 'worldstate',
            badge: f.isHard ? '钢铁裂缝' : '普通裂缝',
            title: `${f.tierZh} · ${f.missionType}`,
            subtitle: `${f.node}（${f.enemy}）`,
            target: {page: 'console'},
          });
          if (out.length >= 36) break;
        }
      }
    }

    return out.slice(0, 36);
  }, [open, query, category, worldState]);

  const safeIndex = hits.length > 0 ? Math.min(activeIndex, hits.length - 1) : 0;

  if (!open) return null;

  function choose(hit: SearchHit) {
    onSelect(hit.target);
    onClose();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (hits.length > 0) setActiveIndex(i => (i + 1) % hits.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (hits.length > 0) setActiveIndex(i => (i - 1 + hits.length) % hits.length);
    } else if (e.key === 'Enter' && hits[safeIndex]) {
      e.preventDefault();
      choose(hits[safeIndex]);
    }
  }

  return (
    <div
      className="modal-scrim global-search-scrim"
      role="dialog"
      aria-modal="true"
      aria-label="全局跨模块搜索"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
      data-testid="global-search-modal"
    >
      <div className="panel global-search-dialog">
        <div className="global-search-head">
          <span className="global-search-icon" aria-hidden="true">
            ⌕
          </span>
          <input
            ref={inputRef}
            type="search"
            aria-label="全局搜索关键词"
            placeholder="搜武器配卡、战甲枪刀架、玩法模式、同伴/机甲、大嘴技能或世界状态…"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            data-testid="global-search-input"
          />
          <button type="button" onClick={onClose} aria-label="关闭全局搜索">
            ✕
          </button>
        </div>

        <div className="global-search-cats" role="tablist" aria-label="搜索分类筛选">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={category === cat}
              onClick={() => {
                setCategory(cat);
                setActiveIndex(0);
              }}
            >
              {cat === 'all' ? '全部' : CAT_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="global-search-body">
          {query.trim() && onOpenWiki && (
            <button
              type="button"
              className="primary"
              onClick={() => {
                onOpenWiki(query.trim());
                onClose();
              }}
            >
              在全能速查查询「{query.trim()}」
            </button>
          )}
          {!query.trim() ? (
            <div className="global-search-empty">
              <p>快速直达武器/战甲配卡、玩法模式、同伴机甲、大嘴移植与世界状态，也可一键调起全游戏实时检索。</p>
              <div className="chips">
                {QUICK_TERMS.map(term => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      setQuery(term);
                      setActiveIndex(0);
                      inputRef.current?.focus();
                    }}
                  >
                    试试：{term}
                  </button>
                ))}
              </div>
            </div>
          ) : hits.length === 0 ? (
            <p className="global-search-empty">
              精选配卡库中未匹配到「{query.trim()}」，点上方按钮直接用「全能速查」检索全游戏 600+ 武器与材料！
            </p>
          ) : (
            <ul className="global-search-results" role="listbox" aria-label="全局搜索结果">
              {hits.map((hit, idx) => (
                <li key={hit.uid}>
                  <button
                    type="button"
                    className={idx === safeIndex ? 'selected' : ''}
                    data-testid={'search-hit:' + hit.uid}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => choose(hit)}
                  >
                    <div className="hit-top">
                      <span className="hit-cat">{CAT_LABELS[hit.category]}</span>
                      <span className="hit-badge">{hit.badge}</span>
                    </div>
                    <strong>{hit.title}</strong>
                    <small>{hit.subtitle}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="global-search-foot">
          <span>↑↓ 选择 · Enter 直达 · Esc 关闭</span>
          <span>共匹配 {hits.length} 条</span>
        </div>
      </div>
    </div>
  );
}
