import {useMemo,useState} from 'react';
import {
  BUILD_THEORY_PLAYBOOK,
  generateWarframeTutorialBuild,
  generateWeaponTutorialBuild,
  type WarframeDefenseStyle,
  type WarframeWorkshopGoal,
  type WorkshopScenario,
  type WorkshopWeaponType,
} from '../domain/build-theory';

const WEAPON_TYPE_OPTIONS: Array<{id: WorkshopWeaponType; label: string}> = [
  {id: 'rifle', label: '步枪 / 弓 / 狙 / 发射器'},
  {id: 'shotgun', label: '霰弹枪'},
  {id: 'secondary', label: '副武器（手枪/光束）'},
  {id: 'melee-light', label: '近战平砍（12x 连击）'},
  {id: 'melee-heavy', label: '近战重击 / 投掷战刃'},
];

const SCENARIO_OPTIONS: Array<{id: WorkshopScenario; label: string}> = [
  {id: 'daily', label: '日常割草（常规/裂隙/突击）'},
  {id: 'steel-path', label: '钢铁之路 / 双科研攻坚'},
  {id: 'boss', label: 'Boss / 三傻 / 执刑官'},
];

const WF_GOAL_OPTIONS: Array<{id: WarframeWorkshopGoal; label: string}> = [
  {id: 'daily-nuke', label: '日常技能清图（配置 A）'},
  {id: 'endgame-tank', label: '钢铁/科研攻坚（配置 B）'},
  {id: 'gun-platform', label: '纯枪架武器平台（配置 C）'},
  {id: 'melee-platform', label: '纯刀架近战平台（配置 C）'},
  {id: 'loot', label: '刷材料摸尸队'},
];

const WF_DEFENSE_OPTIONS: Array<{id: WarframeDefenseStyle; label: string}> = [
  {id: 'shield-gate', label: '护盾高 / 有技能回盾（护盾保险流）'},
  {id: 'health-armor', label: '血甲高 / 吸血（适应血甲流）'},
  {id: 'invuln-overguard', label: '自带无敌或超宏（亡魂/犀牛/但丁/库勒沃）'},
];

export function BuildWorkshopPanel() {
  const [section, setSection] = useState<'weapon' | 'warframe' | 'playbook'>('weapon');

  // Weapon interactive state
  const [weaponType, setWeaponType] = useState<WorkshopWeaponType>('rifle');
  const [highCrit, setHighCrit] = useState(true);
  const [highStatus, setHighStatus] = useState(true);
  const [hasSlash, setHasSlash] = useState(false);
  const [hasInnateElement, setHasInnateElement] = useState(false);
  const [hasAoeOrBeam, setHasAoeOrBeam] = useState(false);
  const [scenario, setScenario] = useState<WorkshopScenario>('steel-path');
  const [hasArmorStrip, setHasArmorStrip] = useState(false);

  // Warframe interactive state
  const [wfGoal, setWfGoal] = useState<WarframeWorkshopGoal>('gun-platform');
  const [wfDefense, setWfDefense] = useState<WarframeDefenseStyle>('invuln-overguard');

  const weaponResult = useMemo(
    () =>
      generateWeaponTutorialBuild({
        weaponType,
        highCrit,
        highStatus,
        hasSlash,
        hasInnateElement,
        hasAoeOrBeam,
        scenario,
        hasArmorStrip,
      }),
    [weaponType, highCrit, highStatus, hasSlash, hasInnateElement, hasAoeOrBeam, scenario, hasArmorStrip],
  );

  const warframeResult = useMemo(
    () => generateWarframeTutorialBuild({goal: wfGoal, defense: wfDefense}),
    [wfGoal, wfDefense],
  );

  return (
    <div className="incarnon-browser" data-testid="build-workshop-panel">
      <div className="ws-fissure-filters" role="tablist" aria-label="配卡教学工坊模式">
        <button
          type="button"
          role="tab"
          aria-selected={section === 'weapon'}
          aria-pressed={section === 'weapon'}
          onClick={() => setSection('weapon')}
          data-testid="workshop-tab-weapon"
        >
          🔫 武器自配推演教学
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'warframe'}
          aria-pressed={section === 'warframe'}
          onClick={() => setSection('warframe')}
          data-testid="workshop-tab-warframe"
        >
          🛡 战甲自配推演教学
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'playbook'}
          aria-pressed={section === 'playbook'}
          onClick={() => setSection('playbook')}
          data-testid="workshop-tab-playbook"
        >
          📖 5 分钟配卡底层心法
        </button>
      </div>

      {section === 'weapon' && (
        <div className="incarnon-browser" data-testid="workshop-weapon-view">
          <div className="incarnon-guide-card">
            <p className="eyebrow">STEP 1 · 勾选你手头武器的面板与实战场景</p>
            <div className="helminth-controls">
              <div className="ws-fissure-filters" role="group" aria-label="选择武器大类">
                {WEAPON_TYPE_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={weaponType === opt.id}
                    onClick={() => setWeaponType(opt.id)}
                    data-testid={`ws-wtype-${opt.id}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="ws-fissure-filters" role="group" aria-label="选择使用场景">
                {SCENARIO_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={scenario === opt.id}
                    onClick={() => setScenario(opt.id)}
                    data-testid={`ws-scenario-${opt.id}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="chips" role="group" aria-label="勾选武器面板与辅助特性">
                <button
                  type="button"
                  aria-pressed={highCrit}
                  onClick={() => setHighCrit(v => !v)}
                  data-testid="ws-toggle-crit"
                >
                  {highCrit ? '✓ ' : ''}基础暴击 ≥20%
                </button>
                <button
                  type="button"
                  aria-pressed={highStatus}
                  onClick={() => setHighStatus(v => !v)}
                  data-testid="ws-toggle-status"
                >
                  {highStatus ? '✓ ' : ''}基础触发 ≥20%
                </button>
                <button
                  type="button"
                  aria-pressed={hasSlash}
                  onClick={() => setHasSlash(v => !v)}
                  data-testid="ws-toggle-slash"
                >
                  {hasSlash ? '✓ ' : ''}自带高切割 / 强制切割
                </button>
                <button
                  type="button"
                  aria-pressed={hasInnateElement}
                  onClick={() => setHasInnateElement(v => !v)}
                >
                  {hasInnateElement ? '✓ ' : ''}自带原生元素（火/毒/冰/电）
                </button>
                <button
                  type="button"
                  aria-pressed={hasAoeOrBeam}
                  onClick={() => setHasAoeOrBeam(v => !v)}
                >
                  {hasAoeOrBeam ? '✓ ' : ''}大范围爆炸 / 链式光束
                </button>
                <button
                  type="button"
                  aria-pressed={hasArmorStrip}
                  onClick={() => setHasArmorStrip(v => !v)}
                  data-testid="ws-toggle-strip"
                >
                  {hasArmorStrip ? '✓ ' : ''}战甲带剥甲或 2 颗绿源力石
                </button>
              </div>
            </div>
          </div>

          <article className="incarnon-guide-card" data-testid="workshop-weapon-result">
            <p className="eyebrow">STEP 2 · 逐槽配卡原理拆解</p>
            <h4>{weaponResult.title}</h4>
            <p className="incarnon-summary">{weaponResult.summary}</p>

            <div className="build-explain-box">
              <strong>🧪 元素为什么这样选</strong>
              <p>{weaponResult.elementVerdict}</p>
            </div>

            <div className="workshop-step-list">
              {weaponResult.steps.map(step => (
                <div key={step.slot} className="workshop-step-item">
                  <div className="weapon-variant-head">
                    <span className="variant-tag is-prime">{step.bucket}</span>
                    <b>{step.slot}</b>
                  </div>
                  <p className="workshop-mod-line">
                    推荐卡：<b>{step.modZh}</b>
                  </p>
                  <p className="workshop-why">{step.why}</p>
                  <small>前期平替：{step.budgetAlt}</small>
                </div>
              ))}
            </div>

            <div className="incarnon-meta-lines">
              <p>
                <b>赋能建议：</b>
                {weaponResult.arcaneAdvice}
              </p>
              <p>
                <b>战甲搭配建议：</b>
                {weaponResult.warframeAdvice}
              </p>
            </div>
          </article>
        </div>
      )}

      {section === 'warframe' && (
        <div className="incarnon-browser" data-testid="workshop-warframe-view">
          <div className="incarnon-guide-card">
            <p className="eyebrow">STEP 1 · 选择你想配的战甲定位与身板类型</p>
            <div className="helminth-controls">
              <div className="ws-fissure-filters" role="group" aria-label="战甲配卡目标">
                {WF_GOAL_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={wfGoal === opt.id}
                    onClick={() => setWfGoal(opt.id)}
                    data-testid={`ws-wfgoal-${opt.id}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="ws-fissure-filters" role="group" aria-label="战甲生存身板类型">
                {WF_DEFENSE_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={wfDefense === opt.id}
                    onClick={() => setWfDefense(opt.id)}
                    data-testid={`ws-wfdef-${opt.id}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <article className="incarnon-guide-card warframe-build-card" data-testid="workshop-warframe-result">
            <p className="eyebrow">STEP 2 · 战甲四维、生存与专配结论</p>
            <h4>{warframeResult.title}</h4>
            <div className="incarnon-meta-lines">
              <p>
                <b>四维属性取舍：</b>
                {warframeResult.statsFocus}
              </p>
              <p>
                <b>生存体系怎么搭：</b>
                {warframeResult.survivalPlan}
              </p>
              <p>
                <b>回蓝续航闭环：</b>
                {warframeResult.energyLoop}
              </p>
              <p>
                <b>大嘴移植方向：</b>
                {warframeResult.helminthAdvice}
              </p>
            </div>
            <div className="incarnon-build-box">
              <p>
                <b>核心槽位清单：</b>
              </p>
              <div className="chips" style={{margin: '4px 0'}}>
                {warframeResult.modChecklist.map(m => (
                  <span key={m}>{m}</span>
                ))}
              </div>
            </div>
            <div className="build-explain-box">
              <strong>⚖️ 配置槽分流与专配建议</strong>
              <p>{warframeResult.dedicatedConfigAdvice}</p>
            </div>
          </article>
        </div>
      )}

      {section === 'playbook' && (
        <div className="incarnon-guide-list" data-testid="workshop-playbook-view">
          {BUILD_THEORY_PLAYBOOK.map(card => (
            <article key={card.id} className="incarnon-guide-card">
              <div className="console-card-head" style={{marginBottom: 4}}>
                <div>
                  <p className="eyebrow">📖 {card.tag}</p>
                  <h4>{card.title}</h4>
                </div>
              </div>
              <div className="incarnon-evo-box">
                <ul>
                  {card.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
