import {useState} from 'react';
import {RESOURCE_NAMES,type Catalog,type ProfileDocument} from '../domain/model';
import {ARBITRATION_CACHE_KEY} from '../storage/arbitration-cache';
import {CN_DROPS_CACHE_KEY} from '../storage/cn-drops-cache';
import type {PlannerDB} from '../storage/db';
import {LIVE_WIKI_CACHE_KEY} from '../storage/live-wiki-cache';
import {RIVEN_MARKET_CACHE_KEY} from '../storage/riven-market-cache';

function number(fd: FormData, key: string) {
  const s = String(fd.get(key) ?? '');
  if (s.trim() === '') return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) throw Error('请输入非负数字；留空表示未知');
  return n;
}

export function ProfilePanel({
  profile,
  catalog,
  db,
  mutate,
  onError,
  resourceNames = {},
}: {
  profile: ProfileDocument;
  catalog: Readonly<Catalog>;
  db?: PlannerDB;
  mutate: (edit: (p: ProfileDocument) => void, description: string) => void;
  onError: (s: string) => void;
  resourceNames?: Record<string, string>;
}) {
  const [budgetNode, setBudgetNode] = useState('torid');
  const [cacheNote, setCacheNote] = useState('');
  const [clearingCache, setClearingCache] = useState(false);
  const allNodes = [...catalog.nodes, ...profile.customNodes];

  async function clearOnlineCaches() {
    if (!db || db.unavailable) {
      setCacheNote('当前本地数据库不可用，无需清理。');
      return;
    }
    setClearingCache(true);
    setCacheNote('');
    try {
      await Promise.all([
        db.meta.delete(LIVE_WIKI_CACHE_KEY),
        db.meta.delete(CN_DROPS_CACHE_KEY),
        db.meta.delete(ARBITRATION_CACHE_KEY),
        db.meta.delete(RIVEN_MARKET_CACHE_KEY),
      ]);
      setCacheNote('✓ 已清理百科、全中文掉落表、仲裁排期与紫卡行情本地缓存（你的个人档案与设置完全保留）。');
    } catch {
      setCacheNote('清理缓存时出现异常，请稍后重试。');
    } finally {
      setClearingCache(false);
    }
  }

  return (
    <section className="profile-page">
      <div className="section-heading">
        <div>
          <p className="eyebrow">你的账号 / 轻量化个人中心</p>
          <h2>账号档案与缓存管理</h2>
          <p>记录当前段位、主力战甲与目标，同时可随时清理联网缓存释放手机空间。</p>
        </div>
      </div>

      <div className="profile-grid">
        <form
          className="panel"
          key={
            profile.id +
            ':profile:' +
            JSON.stringify([
              profile.name,
              profile.masteryRank,
              profile.targetRank,
              profile.dailyMinutes,
              profile.mainFrame,
            ])
          }
          onSubmit={e => {
            e.preventDefault();
            try {
              const fd = new FormData(e.currentTarget),
                masteryRank = number(fd, 'mr'),
                targetRank = number(fd, 'target'),
                dailyMinutes = number(fd, 'minutes'),
                name = String(fd.get('name')),
                mainFrame = String(fd.get('frame'));
              mutate(
                p => Object.assign(p, {masteryRank, targetRank, dailyMinutes, name, mainFrame}),
                '更新账号档案',
              );
            } catch (e) {
              onError(String(e));
            }
          }}
        >
          <h3>账号档案</h3>
          <label>
            档案名称
            <input name="name" defaultValue={profile.name} required maxLength={100} />
          </label>
          <div className="field-pair">
            <label>
              当前段位
              <input name="mr" type="number" min="0" step="1" defaultValue={profile.masteryRank ?? ''} />
            </label>
            <label>
              目标段位
              <input name="target" type="number" min="0" step="1" defaultValue={profile.targetRank ?? ''} />
            </label>
          </div>
          <label>
            每日游戏时间（分钟）
            <input name="minutes" type="number" min="0" defaultValue={profile.dailyMinutes ?? ''} />
          </label>
          <label>
            主要战甲
            <input name="frame" defaultValue={profile.mainFrame} maxLength={100} />
          </label>
          <button className="primary">保存账号档案</button>
        </form>

        <section className="panel" aria-label="本地缓存与空间管理" data-testid="cache-manager-panel">
          <h3>🧹 本地缓存与存储管理</h3>
          <p className="microcopy">
            全中文掉落表（约 3.5 MB 缓存）、WFCD 百科检索记录、仲裁排期与 DE 紫卡行情均为按需下载并缓存于本机 IndexedDB。游戏热补后或想释放手机空间时可一键清理，下次点开再自动重新下载。
          </p>
          <button
            type="button"
            disabled={clearingCache}
            onClick={() => void clearOnlineCaches()}
            data-testid="clear-online-caches-btn"
          >
            {clearingCache ? '清理中…' : '🧹 清理在线数据缓存（不影响个人档案）'}
          </button>
          {cacheNote && (
            <p className="microcopy ws-verified-line" role="status" data-testid="cache-clear-status">
              {cacheNote}
            </p>
          )}
        </section>
      </div>

      <details className="panel" style={{marginTop: 14}}>
        <summary style={{cursor: 'pointer', fontWeight: 600}}>
          高级选项：手工库存与个人资源预留（兼容旧版档案数据）
        </summary>
        <div className="profile-grid" style={{marginTop: 12}}>
          <form
            className="panel"
            key={profile.id + ':stock:' + JSON.stringify(profile.stock)}
            onSubmit={e => {
              e.preventDefault();
              try {
                const fd = new FormData(e.currentTarget),
                  values = Object.fromEntries(Object.keys(profile.stock).map(k => [k, number(fd, k)]));
                mutate(p => {
                  p.stock = values;
                }, '更新手工库存');
              } catch (e) {
                onError(String(e));
              }
            }}
          >
            <h3>手工库存</h3>
            <p>仅手工备忘，不自动扣除材料。</p>
            {Object.entries(profile.stock).map(([k, v]) => (
              <label key={k}>
                {RESOURCE_NAMES[k] ?? resourceNames[k] ?? `旧档资源（${k}）`}库存
                <input name={k} type="number" min="0" defaultValue={v ?? ''} />
              </label>
            ))}
            <button className="primary">保存库存</button>
          </form>

          <form
            className="panel budget-panel"
            key={profile.id + ':budget:' + budgetNode + ':' + JSON.stringify(profile.budget[budgetNode])}
            onSubmit={e => {
              e.preventDefault();
              try {
                const fd = new FormData(e.currentTarget),
                  values = Object.fromEntries(Object.keys(RESOURCE_NAMES).map(k => [k, number(fd, k)]));
                mutate(p => {
                  p.budget[budgetNode] = {...p.budget[budgetNode], ...values};
                }, '更新个人资源预算');
              } catch (e) {
                onError(String(e));
              }
            }}
          >
            <h3>个人资源预留</h3>
            <label>
              预留目标
              <select value={budgetNode} onChange={e => setBudgetNode(e.target.value)}>
                {allNodes.map(n => (
                  <option key={n.id} value={n.goalId}>
                    {n.title}
                  </option>
                ))}
                {Object.keys(profile.budget)
                  .filter(id => !allNodes.some(n => n.goalId === id))
                  .map(id => (
                    <option key={id} value={id}>
                      旧目标 {id}
                    </option>
                  ))}
              </select>
            </label>
            <div className="field-pair">
              {Object.keys(RESOURCE_NAMES).map(k => (
                <label key={k}>
                  {RESOURCE_NAMES[k]}预留
                  <input name={k} type="number" min="0" defaultValue={profile.budget[budgetNode]?.[k] ?? ''} />
                </label>
              ))}
            </div>
            <button className="primary">保存预留</button>
          </form>
        </div>
      </details>
    </section>
  );
}
