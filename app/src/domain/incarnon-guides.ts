import rawCatalog from '../catalog/incarnon-guides.v1.json';
import {stripWeaponVariant} from './riven-weapons';

export type IncarnonSlot = 'primary' | 'secondary' | 'melee';

export interface IncarnonEvolutionPick {
  tier: string;
  pick: string;
  reason: string;
}

export interface IncarnonWeaponGuide {
  id: string;
  english: string;
  nameZh: string;
  slot: IncarnonSlot;
  recommendedVariant: string;
  obtainHint: string;
  scenarios: string[];
  scenarioSummary: string;
  evolutions: IncarnonEvolutionPick[];
  buildDirection: string;
  coreMods: string[];
  arcane: string;
  rivenPriority: string;
  sourceUrl: string;
  unverified?: boolean;
}

export const INCARNON_GUIDE_META = {
  catalogVersion: rawCatalog.catalogVersion,
  checkedAt: rawCatalog.checkedAt,
  sourceUrl: rawCatalog.sourceUrl,
  note: rawCatalog.note,
};

export const INCARNON_GUIDES: IncarnonWeaponGuide[] = rawCatalog.guides as IncarnonWeaponGuide[];

export const INCARNON_SLOT_LABELS: Record<'all' | IncarnonSlot, string> = {
  all: '全部槽位',
  primary: '主武器',
  secondary: '副武器',
  melee: '近战',
};

export const INCARNON_SCENARIO_FILTERS = [
  '全部场景',
  '钢铁清图',
  '单体与中断攻坚',
  '双科研与长线',
  '仲裁与生存',
  'Boss与执刑官',
  '重击与辅助',
] as const;

function norm(s: string): string {
  return stripWeaponVariant(s)
    .replace(/(圣洁|亡魂|破坏者|棱晶|终极|绯红|保障|枢议|勇气|圣装|灵化之源|灵化)/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
}

/**
 * Matches a weapon by Chinese or English name (including Prime/Wraith/Sancti variants)
 * to our verified Incarnon evolution & build guide.
 */
export function findIncarnonGuide(
  nameZh: string,
  englishName?: string | null,
): IncarnonWeaponGuide | null {
  const candidates = [nameZh, englishName ?? ''].map(norm).filter(Boolean);
  if (candidates.length === 0) return null;

  for (const guide of INCARNON_GUIDES) {
    const enNorm = norm(guide.english);
    const zhNorm = norm(guide.nameZh);
    for (const c of candidates) {
      if (c === enNorm || c === zhNorm) return guide;
    }
  }
  return null;
}

export function filterIncarnonGuides(
  query: string,
  slot: 'all' | IncarnonSlot = 'all',
  scenario = '全部场景',
): IncarnonWeaponGuide[] {
  const q = query.trim().toLowerCase();
  return INCARNON_GUIDES.filter(g => {
    if (slot !== 'all' && g.slot !== slot) return false;
    if (scenario !== '全部场景' && !g.scenarios.includes(scenario)) return false;
    if (!q) return true;
    const hay = `${g.nameZh} ${g.english} ${g.recommendedVariant} ${g.buildDirection} ${g.scenarios.join(' ')} ${g.scenarioSummary}`.toLowerCase();
    return hay.includes(q);
  });
}
