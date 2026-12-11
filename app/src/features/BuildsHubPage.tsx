import {useEffect,useState} from 'react';
import {COMPANION_VEHICLE_ENTRIES} from '../domain/build-theory';
import type {IncarnonSlot} from '../domain/incarnon-guides';
import {findRivenWeapon} from '../domain/riven-weapons';
import {GAME_MODES,WARFRAME_BUILDS} from '../domain/warframe-builds';
import {ALL_WEAPON_BUILDS,WEAPON_BUILD_META} from '../domain/weapon-builds';
import type {WorldStateSnapshot} from '../domain/worldstate';
import {BuildWorkshopPanel} from './BuildWorkshopPanel';
import {CompanionVehiclePanel} from './CompanionVehiclePanel';
import {PatchFreshnessBar} from './PatchFreshnessBar';
import type {RivenPrefill} from './RivenEvaluatorPanel';
import {WarframeAndModesPanel,type WarframePanelFocus} from './WarframeAndModesPanel';
import {WeaponKeepPanel,type WeaponKeepFocus} from './WeaponKeepPanel';

export type BuildsHubTab = 'weapons' | 'warframes' | 'modes' | 'companions' | 'workshop';

export interface BuildsHubFocus {
  tab: BuildsHubTab;
  query?: string;
  keepMode?: 'keep' | 'builds';
  nonce: number;
}

interface Props {
  initialFocus?: BuildsHubFocus | null;
  worldState?: WorldStateSnapshot | null;
  online: boolean;
  onRefreshPatchData: () => Promise<void>;
  onLookupWiki: (query: string) => void;
  onOpenRiven: (prefill: RivenPrefill) => void;
}

export function BuildsHubPage({
  initialFocus,
  worldState = null,
  online,
  onRefreshPatchData,
  onLookupWiki,
  onOpenRiven,
}: Props) {
  const [tab, setTab] = useState<BuildsHubTab>(initialFocus?.tab ?? 'weapons');
  const [weaponFocus, setWeaponFocus] = useState<WeaponKeepFocus | null>(() =>
    initialFocus?.tab === 'weapons'
      ? {mode: initialFocus.keepMode ?? 'builds', query: initialFocus.query ?? '', nonce: initialFocus.nonce}
      : {mode: 'builds', query: '', nonce: 0},
  );
  const [wfFocus, setWfFocus] = useState<WarframePanelFocus | null>(() =>
    initialFocus && (initialFocus.tab === 'warframes' || initialFocus.tab === 'modes')
      ? {
          subtab: initialFocus.tab === 'modes' ? 'modes' : 'builds',
          query: initialFocus.query ?? '',
          nonce: initialFocus.nonce,
        }
      : null,
  );
  const [compQuery, setCompQuery] = useState(
    initialFocus?.tab === 'companions' ? (initialFocus.query ?? '') : '',
  );

  useEffect(() => {
    if (!initialFocus) return;
    setTab(initialFocus.tab);
    if (initialFocus.tab === 'weapons') {
      setWeaponFocus({
        mode: initialFocus.keepMode ?? 'builds',
        query: initialFocus.query ?? '',
        nonce: initialFocus.nonce,
      });
    } else if (initialFocus.tab === 'warframes' || initialFocus.tab === 'modes') {
      setWfFocus({
        subtab: initialFocus.tab === 'modes' ? 'modes' : 'builds',
        query: initialFocus.query ?? '',
        nonce: initialFocus.nonce,
      });
    } else if (initialFocus.tab === 'companions') {
      setCompQuery(initialFocus.query ?? '');
    }
  }, [initialFocus]);

  function openWarframe(warframeQuery: string) {
    setWfFocus(prev => ({subtab: 'builds', query: warframeQuery, nonce: (prev?.nonce ?? 0) + 1}));
    setTab('warframes');
  }

  function openWeapon(weaponQuery: string) {
    setWeaponFocus(prev => ({mode: 'builds', query: weaponQuery, nonce: (prev?.nonce ?? 0) + 1}));
    setTab('weapons');
  }

  function handleOpenRiven(weaponEnglish: string, slot: IncarnonSlot) {
    const dictHit = findRivenWeapon(weaponEnglish);
    onOpenRiven({
      weaponName: weaponEnglish,
      weaponKind: slot === 'melee' ? 'melee' : 'gun',
      rivenCategory: dictHit?.type ?? (slot === 'melee' ? 'melee' : slot === 'secondary' ? 'pistol' : 'rifle'),
      disposition: null,
    });
  }

  return (
    <section className="builds-hub-page" aria-label="配卡与玩法中心" data-testid="builds-hub-page">
      <header className="section-heading">
        <div>
          <p className="eyebrow">BUILDS &amp; PLAYBOOK · 全武器 × 战甲枪刀架 × 模式 × 同伴机甲 × 配卡教学</p>
          <h2>配卡与玩法</h2>
          <p>
            集中查阅全武器 P 版/多变体配卡与紫卡推荐数值、24 个主流战甲与枪/刀架双向联动、11 大玩法模式、同伴 2.0/曲翼/机甲配卡，以及互动自配教学工坊。
          </p>
        </div>
        <div className="wiki-mode-tabs" role="tablist" aria-label="配卡与玩法模块">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'weapons'}
            onClick={() => setTab('weapons')}
            data-testid="builds-tab-weapons"
          >
            ⚔ 武器与防误卖 ({ALL_WEAPON_BUILDS.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'warframes'}
            onClick={() => {
              setWfFocus(prev => ({subtab: 'builds', query: prev?.subtab === 'builds' ? prev.query : '', nonce: (prev?.nonce ?? 0) + 1}));
              setTab('warframes');
            }}
            data-testid="builds-tab-warframes"
          >
            🛡 战甲与枪/刀架 ({WARFRAME_BUILDS.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'modes'}
            onClick={() => {
              setWfFocus(prev => ({subtab: 'modes', query: prev?.subtab === 'modes' ? prev.query : '', nonce: (prev?.nonce ?? 0) + 1}));
              setTab('modes');
            }}
            data-testid="builds-tab-modes"
          >
            🧭 玩法模式 ({GAME_MODES.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'companions'}
            onClick={() => setTab('companions')}
            data-testid="builds-tab-companions"
          >
            🐾 同伴/曲翼/机甲 ({COMPANION_VEHICLE_ENTRIES.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'workshop'}
            onClick={() => setTab('workshop')}
            data-testid="builds-tab-workshop"
          >
            🎓 配卡教学工坊
          </button>
        </div>
      </header>

      <PatchFreshnessBar
        worldState={worldState}
        catalogCheckedAt={WEAPON_BUILD_META.checkedAt}
        online={online}
        onRefreshPatchData={onRefreshPatchData}
      />

      {tab === 'weapons' && (
        <WeaponKeepPanel
          initialFocus={weaponFocus}
          defaultMode="builds"
          onLookupWeapon={onLookupWiki}
          onOpenRiven={handleOpenRiven}
          onOpenWarframe={openWarframe}
        />
      )}

      {(tab === 'warframes' || tab === 'modes') && (
        <WarframeAndModesPanel
          initialFocus={wfFocus}
          hideSecondarySubtabs
          onLookupWiki={onLookupWiki}
          onOpenWeaponBuild={openWeapon}
          onSubtabChange={next => {
            if (next === 'builds' || next === 'modes') setTab(next === 'builds' ? 'warframes' : 'modes');
          }}
        />
      )}

      {tab === 'companions' && (
        <section className="panel" aria-label="同伴、曲翼与殁世机甲配卡">
          <div className="console-card-head">
            <div>
              <p className="eyebrow">COMPANION 2.0 · ARCHWING · NECRAMECH</p>
              <h3>同伴 / 守护 / 同伴武器 / 曲翼 / 殁世机甲</h3>
            </div>
          </div>
          <CompanionVehiclePanel initialQuery={compQuery} onLookupWiki={onLookupWiki} />
        </section>
      )}

      {tab === 'workshop' && (
        <section className="panel" aria-label="配卡教学与自配工坊">
          <div className="console-card-head">
            <div>
              <p className="eyebrow">BUILD WORKSHOP · 独立乘区 × 互动自配推演</p>
              <h3>配卡教学与自配工坊</h3>
            </div>
          </div>
          <BuildWorkshopPanel />
        </section>
      )}
    </section>
  );
}
