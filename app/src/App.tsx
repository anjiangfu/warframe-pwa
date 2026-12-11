import {Suspense,lazy,useEffect,useRef,useState} from 'react';
import {LocalProvider} from './catalog/provider';
import {openDatabase,Repository} from './storage/db';
import {newProfile} from './storage/imports';
import type {ProfileDocument} from './domain/model';
import {UpdateNotice} from './pwa/UpdateNotice';
import {resolveMaterialReference,type MaterialContext,type MaterialSource} from './domain/material-reference';
import type {RelicInitialFocus} from './features/RelicsPage';
import {SessionConsolePage} from './features/SessionConsolePage';
import {LiveWikiPage} from './features/LiveWikiPage';
import {pinnedWikiFocus,type WikiFocus} from './domain/wiki-navigation';
import {GlobalSearchModal} from './features/GlobalSearchModal';
import {syndicateGoals} from './domain/syndicates';
import {craftingGoals} from './domain/crafting';
import type {ProgressPreview} from './domain/goals';
import {getCacheFreshness,type WorldStateSnapshot} from './domain/worldstate';
import {fetchAndCacheWorldState,loadWorldStateCache} from './storage/worldstate-cache';
import {loadActivityReviews,type ActivityReviewMap} from './storage/activity-review-store';
import {addPinnedTarget,loadPinnedTargets,removePinnedTarget,type PinnedWikiTarget} from './storage/pinned-targets-store';
import {applyThemeMode,loadThemeMode,saveThemeMode,type ThemeMode} from './storage/console-prefs';
import type {ConsoleNavTarget} from './domain/session-planner';
import type {GlobalSearchTarget} from './domain/global-search';

const TechTree = lazy(() => import('./features/TechTree').then(m => ({default: m.TechTree})));
const ProfilePanel = lazy(() => import('./features/ProfilePanel').then(m => ({default: m.ProfilePanel})));
const BackupPanel = lazy(() => import('./features/BackupPanel').then(m => ({default: m.BackupPanel})));
const GoalAssistant = lazy(() => import('./features/GoalAssistant').then(m => ({default: m.GoalAssistant})));
const MaterialsPage = lazy(() => import('./features/MaterialsPage').then(m => ({default: m.MaterialsPage})));
const CraftingPage = lazy(() => import('./features/CraftingPage').then(m => ({default: m.CraftingPage})));
const SyndicatePage = lazy(() => import('./features/SyndicatePage').then(m => ({default: m.SyndicatePage})));
const RelicsPage = lazy(() => import('./features/RelicsPage').then(m => ({default: m.RelicsPage})));

const provider = new LocalProvider();
const catalog = provider.getCatalog();
const weaponCatalog = provider.getWeaponCatalog();
const resources = provider.getResourceCatalog();
const crafting = provider.getCraftingCatalog();
const resourceNames = Object.fromEntries(resources.resources.map(m => [m.id, `${m.name}（${m.english}）`]));
const goalCatalog = provider.getGoalCatalog();
const syndicates = provider.getSyndicateCatalog();

const primaryRoutes = [
  ['console', '行动台', '⏱', '行动台·世界'],
  ['wiki', '全能速查', '⌕', '全能速查'],
  ['tree', '科技树', '◇', '互动科技树'],
  ['profile', '我的', '▤', '档案与物资'],
] as const;

const legacyRoutes = [
  ['assistant', '养成助手', '✧', '养成助手'],
  ['materials', '旧材料样本', '⌕', '材料查询'],
  ['crafting', '制作缺口', '▱', '制作缺口'],
  ['syndicates', '六人组晋升', '⊙', '集团晋升'],
  ['relics', '遗物快照', '◈', '虚空遗物'],
  ['log', '行动日志', '≡', '行动日志'],
] as const;

const THEME_LABELS: Array<[ThemeMode, string]> = [
  ['auto', '自动'],
  ['dark', '深色'],
  ['light', '浅色'],
];

export function App() {
  const [materialContext, setMaterialContext] = useState<MaterialContext>();
  const [materialDirectId, setMaterialDirectId] = useState<string>();
  const [recipeId, setRecipeId] = useState<string>();
  const [syndicateId, setSyndicateId] = useState<string>();
  const [assistantGoal, setAssistantGoal] = useState<string>();
  const [treeTarget, setTreeTarget] = useState<string>();
  const [relicFocus, setRelicFocus] = useState<{key: number; focus: RelicInitialFocus}>();
  const [wikiRequest, setWikiRequest] = useState<{key: number; focus?: WikiFocus}>({key: 0});
  const [searchOpen, setSearchOpen] = useState(false);
  const [activityReviews, setActivityReviews] = useState<ActivityReviewMap>({});
  const [pinnedTargets, setPinnedTargets] = useState<PinnedWikiTarget[]>([]);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [repo, setRepo] = useState<Repository>();
  const [profiles, setProfiles] = useState<ProfileDocument[]>([]);
  const [active, setActive] = useState('');
  const [page, setPage] = useState(() => location.hash.slice(1) || 'console');
  const [message, setMessage] = useState('正在打开本地档案…');
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);
  const [reloading, setReloading] = useState(false);
  const [worldState, setWorldState] = useState<WorldStateSnapshot | null>(null);
  const [worldStateLoading, setWorldStateLoading] = useState(false);
  const [worldStateError, setWorldStateError] = useState('');

  const queue = useRef<Promise<void>>(Promise.resolve());
  const current = useRef<ProfileDocument | undefined>(undefined);
  const channel = useRef<BroadcastChannel | null>(null);
  const profile = profiles.find(p => p.id === active);
  current.current = profile;
  const errorRef = useRef(error);
  errorRef.current = error;

  const refresh = async (r: Repository) => {
    const list = await r.list();
    setProfiles(list);
    setActive(id => (list.some(p => p.id === id) ? id : list[0]?.id ?? ''));
  };

  useEffect(() => {
    applyThemeMode(themeMode);
    if (themeMode !== 'auto' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => applyThemeMode('auto');
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [themeMode]);

  useEffect(() => {
    let disposed = false;
    const c = new BroadcastChannel('tenno-profile-changes');
    channel.current = c;
    let close = () => {};
    void openDatabase('tenno-planner', s => {
      setError(s);
      setLocked(true);
    })
      .then(async db => {
        if (disposed) {
          db.close();
          return;
        }
        close = () => db.close();
        const r = new Repository(db);
        setRepo(r);
        await refresh(r);
        const [cachedWorld, savedReviews, savedPins] = await Promise.all([
          loadWorldStateCache(db),
          loadActivityReviews(db),
          loadPinnedTargets(db),
        ]);
        if (!disposed && cachedWorld) setWorldState(cachedWorld);
        if (!disposed) {
          setActivityReviews(savedReviews);
          setPinnedTargets(savedPins);
        }
        setMessage('本地档案就绪');
        c.onmessage = () => {
          void queue.current
            .then(() => {
              const dirty =
                !!document.querySelector('form[data-dirty=true]') ||
                [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('form input:not([type=checkbox]),form textarea,.node-detail textarea')].some(
                  el => el.type !== 'file' && el.value !== el.defaultValue,
                );
              if (dirty) {
                setError('其他页面修改了档案。当前未提交输入已保留；请复制需要保留的内容后重新载入。');
                return;
              }
              return refresh(r);
            })
            .catch(e => setError(String(e)));
        };
      })
      .catch(e => {
        setError(String(e));
        setLocked(true);
      });
    const hash = () => setPage(location.hash.slice(1) || 'console');
    const network = () => setOnline(navigator.onLine);
    const shortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(v => !v);
      }
    };
    window.addEventListener('hashchange', hash);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    window.addEventListener('keydown', shortcut);
    return () => {
      disposed = true;
      close();
      c.close();
      window.removeEventListener('hashchange', hash);
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
      window.removeEventListener('keydown', shortcut);
    };
  }, []);

  function changeTheme(next: ThemeMode) {
    setThemeMode(next);
    saveThemeMode(next);
  }
  function pinWikiTarget(target: PinnedWikiTarget) {
    void addPinnedTarget(repo?.db, target).then(setPinnedTargets);
  }
  function unpinWikiTarget(id: string) {
    void removePinnedTarget(repo?.db, id).then(setPinnedTargets);
  }
  function bumpMasteryRank() {
    void mutate(p => {
      p.masteryRank = (p.masteryRank ?? 0) + 1;
    }, '快速提升当前段位');
  }
  function openGlobalSearch() {
    if (repo && !repo.db.unavailable) void loadActivityReviews(repo.db).then(setActivityReviews);
    setSearchOpen(true);
  }
  function hasUnsavedForm() {
    return (
      !!document.querySelector('form[data-dirty=true]') ||
      [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('form input:not([type=checkbox]),form textarea,.node-detail textarea')].some(
        el => el.type !== 'file' && el.value !== el.defaultValue,
      )
    );
  }
  function navigate(to: string) {
    location.hash = to;
    setPage(to);
  }
  async function syncWorldState() {
    if (worldStateLoading) return;
    if (!navigator.onLine) {
      setWorldStateError('当前浏览器处于离线状态，已保留上次本地缓存。');
      return;
    }
    setWorldStateLoading(true);
    setWorldStateError('');
    try {
      const snapshot = await fetchAndCacheWorldState(repo?.db);
      setWorldState(snapshot);
    } catch (e) {
      setWorldStateError('同步失败（已保留上次缓存）：' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setWorldStateLoading(false);
    }
  }
  function openWiki(focus?: WikiFocus) {
    setWikiRequest(previous => ({key: previous.key + 1, focus}));
    navigate('wiki');
  }
  function navigateFromConsole(target: ConsoleNavTarget) {
    if (target.page === 'assistant') {
      if (target.id) setAssistantGoal(target.id);
      navigate('assistant');
    } else if (target.page === 'tree') {
      if (target.id) setTreeTarget(target.id);
      navigate('tree');
    } else if (target.page === 'crafting') {
      if (target.id) setRecipeId(target.id);
      navigate('crafting');
    } else if (target.page === 'syndicates') {
      if (target.id) setSyndicateId(target.id);
      navigate('syndicates');
    } else {
      navigate(target.page);
    }
  }
  function navigateFromSearch(target: GlobalSearchTarget) {
    if (hasUnsavedForm()) {
      setError('全局搜索跳转未执行：当前页面有未保存表单，请先保存或放弃后再跳转。输入已保留。');
      return;
    }
    if (target.page === 'tree') {
      if (target.id) setTreeTarget(target.id);
      navigate('tree');
    } else if (target.page === 'assistant') {
      if (target.id) setAssistantGoal(target.id);
      navigate('assistant');
    } else if (target.page === 'materials') {
      setMaterialContext(undefined);
      setMaterialDirectId(target.id);
      navigate('materials');
    } else if (target.page === 'crafting') {
      if (target.id) setRecipeId(target.id);
      navigate('crafting');
    } else if (target.page === 'syndicates') {
      if (target.id) setSyndicateId(target.id);
      navigate('syndicates');
    } else if (target.page === 'relics') {
      if (target.relicMode) setRelicFocus({key: Date.now(), focus: {mode: target.relicMode, query: target.relicQuery, id: target.id}});
      navigate('relics');
    } else {
      navigate('console');
    }
  }
  function mutate(edit: (p: ProfileDocument) => void, description: string) {
    if (!repo || locked) {
      setError('写入已暂停，请先处理更新或数据库提示。');
      return Promise.resolve(false);
    }
    setPending(n => n + 1);
    setMessage('正在保存…');
    const id = active;
    let succeeded = false;
    queue.current = queue.current
      .then(async () => {
        const base = current.current;
        if (!base || base.id !== id) throw Error('档案已切换，请重新修改');
        const next = structuredClone(base);
        edit(next);
        next.events.unshift({time: new Date().toISOString(), text: description});
        const saved = await repo.save(next, base.revision);
        current.current = saved;
        setProfiles(ps => ps.map(p => (p.id === saved.id ? saved : p)));
        channel.current?.postMessage('changed');
        setMessage('已保存到此设备');
        setError('');
        succeeded = true;
      })
      .catch(e => {
        setError('未保存：' + String(e));
        setMessage('保存失败，请保留输入并重试');
      })
      .finally(() => setPending(n => n - 1));
    return queue.current.then(() => succeeded);
  }
  async function applyDraft(preview: ProgressPreview, selected: string[]) {
    if (!repo || locked) return false;
    setPending(n => n + 1);
    setMessage('正在备份并应用草案…');
    let ok = false;
    queue.current = queue.current
      .then(async () => {
        const saved = await repo.applyProgressDraft(preview, selected);
        current.current = saved;
        setActive(saved.id);
        setProfiles(ps => ps.map(p => (p.id === saved.id ? saved : p)));
        channel.current?.postMessage('changed');
        setMessage('草案已应用，旧档已备份');
        setError('');
        ok = true;
      })
      .catch(e => {
        setMessage('草案未应用');
        setError(String(e));
      })
      .finally(() => setPending(n => n - 1));
    await queue.current;
    return ok;
  }
  async function create(template: boolean) {
    if (!repo || locked) return;
    try {
      const p = newProfile(catalog, crypto.randomUUID(), template ? '我的行动档案' : '空白行动档案', template);
      await repo.create(p);
      await refresh(repo);
      setActive(p.id);
      setMessage('已创建本地档案');
    } catch (e) {
      setError(String(e));
    }
  }

  const allGoals = profile
    ? {...goalCatalog, goals: [...goalCatalog.goals, ...craftingGoals(crafting, profile), ...syndicateGoals(syndicates, profile)]}
    : goalCatalog;

  function openMaterial(id: string, source: MaterialSource, from: MaterialContext['from'] = 'crafting') {
    setMaterialDirectId(undefined);
    setMaterialContext({id, source, from, profileId: active || undefined});
    navigate('materials');
  }

  const materialReference = resolveMaterialReference(materialContext, profile, crafting, weaponCatalog, goalCatalog, syndicates);
  const done = profile ? Object.values(profile.statuses).filter(s => s === 'done').length : 0;
  const wsFreshness = getCacheFreshness(worldState?.meta);
  const wsStatusText =
    wsFreshness === 'fresh' && worldState
      ? `动态资料：已同步 ${new Date(worldState.meta.fetchedAt).toLocaleTimeString('zh-CN', {hour: '2-digit', minute: '2-digit', hour12: false})}`
      : wsFreshness === 'stale'
        ? '动态资料：缓存可能已过期'
        : '动态资料：尚未同步';
  const onLegacyPage = legacyRoutes.some(([id]) => id === page);
  const onMinePage = page === 'profile' || page === 'backup';
  const pinnedIds = new Set(pinnedTargets.map(t => t.id));

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brandmark">✦</span>
          <div>
            <b>天诺星图</b>
            <span>手机副屏 · 本地档案</span>
          </div>
        </div>
        <div className="sidebar-profile">
          <small>当前档案</small>
          <select aria-label="切换档案" value={active} disabled={pending > 0 || locked} onChange={e => setActive(e.target.value)}>
            <option value="" disabled>
              尚未创建
            </option>
            {profiles.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="rank-display">
            <span>
              <small>MR</small>
              <strong data-testid="mr-value">{profile?.masteryRank ?? '?'}</strong>
            </span>
            <span>
              目标 {profile?.targetRank ?? '未知'}
              <br />
              <small>{profile?.dailyMinutes ?? '未知'} 分钟 / 日</small>
            </span>
          </div>
          <div className="progress-track">
            <i style={{width: profile ? `${Math.min(100, (done / (29 + profile.customNodes.length)) * 100)}%` : '0%'}} />
          </div>
          <p>{done} 项目标已完成</p>
        </div>

        <nav aria-label="主导航">
          {primaryRoutes.map(([id, shortTitle, icon, label]) => {
            const isActive = id === 'profile' ? onMinePage : page === id;
            return (
              <button key={id} aria-label={label} className={isActive ? 'active' : ''} onClick={() => navigate(id)}>
                <span>{icon}</span>
                {shortTitle}
                <i>↗</i>
              </button>
            );
          })}
        </nav>

        <details className="sidebar-more" open={onLegacyPage || undefined}>
          <summary>更多离线工具（旧样本）</summary>
          <div className="sidebar-more-list">
            {legacyRoutes.map(([id, title, icon, label]) => (
              <button
                key={id}
                aria-label={label}
                className={page === id ? 'active' : ''}
                onClick={() => {
                  if (id === 'materials') {
                    setMaterialContext(undefined);
                    setMaterialDirectId(undefined);
                  }
                  navigate(id);
                }}
              >
                <span>{icon}</span>
                {title}
                <i>↗</i>
              </button>
            ))}
          </div>
        </details>

        <div className="sidebar-foot">
          <span className="local-dot" />
          个人资料仅存此设备
          <p>{wsStatusText}</p>
          <button
            type="button"
            aria-label="备份与恢复"
            className={page === 'backup' ? 'active' : ''}
            onClick={() => navigate('backup')}
          >
            ⇅ 备份与恢复
          </button>
          <button onClick={() => void create(false)} disabled={!repo || locked || pending > 0}>
            ＋ 新建空白档案
          </button>
        </div>
      </aside>

      <main className="main">
        {repo && <UpdateNotice repo={repo} queue={queue} lock={setLocked} hasError={() => !!errorRef.current} />}
        <header className="topbar">
          <div>
            <p className="eyebrow">TENNO / 个人进度终端</p>
            <h1>把下一步，变成自己的路线。</h1>
            <p>电脑玩游戏时的手机副屏：周常轮换、自动待办、全能活速查与紫卡鉴别。</p>
          </div>
          <div className="topbar-tools">
            <div className="theme-switch" role="group" aria-label="外观主题" data-testid="theme-switch">
              {THEME_LABELS.map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={themeMode === mode}
                  data-testid={`theme-${mode}`}
                  onClick={() => changeTheme(mode)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="global-search-trigger"
              aria-label="打开全局搜索"
              data-testid="global-search-trigger"
              onClick={openGlobalSearch}
            >
              <span>⌕ 全局搜索</span>
              <kbd>Ctrl K</kbd>
            </button>
            <span className="connection">
              {online ? '● 浏览器在线' : '○ 当前离线'}
              <small>档案在本机</small>
            </span>
          </div>
        </header>

        <div className="save-line">
          <span role="status" aria-live="polite">
            {pending ? `正在保存 ${pending} 项修改…` : message}
          </span>
          <span>活数据检索 · 个人档案在本机</span>
        </div>

        {error && (
          <div className="error-banner" role="alert">
            {error}
            <button
              disabled={reloading || repo?.db.unavailable}
              onClick={() => {
                if (repo) {
                  setReloading(true);
                  setMessage('正在重新载入…');
                  void queue.current
                    .then(() => refresh(repo))
                    .then(() => {
                      setError('');
                      setMessage('已重新载入，请重新编辑未保存内容');
                    })
                    .catch(e => setError(String(e)))
                    .finally(() => setReloading(false));
                }
              }}
            >
              重新载入档案
            </button>
          </div>
        )}

        <div className="workspace" inert={locked || reloading || undefined}>
          {onMinePage && (
            <div className="mine-subnav" role="tablist" aria-label="我的页面切换" data-testid="mine-subnav">
              <button
                type="button"
                role="tab"
                aria-selected={page === 'profile'}
                onClick={() => navigate('profile')}
              >
                ▤ 档案与物资
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={page === 'backup'}
                onClick={() => navigate('backup')}
                data-testid="mine-tab-backup"
              >
                ⇅ 备份与恢复
              </button>
              {profile && (
                <button type="button" onClick={() => navigate('log')}>
                  ≡ 行动日志（{profile.events.length}）
                </button>
              )}
            </div>
          )}

          {!profile && !['console', 'wiki', 'backup', 'materials', 'crafting', 'syndicates', 'relics'].includes(page) ? (
            <section className="welcome panel">
              <div className="welcome-symbol">✦</div>
              <p className="eyebrow">一个属于你的养成起点</p>
              <h2>七条路线，随你选择。</h2>
              <p>首次创建时，可使用你原有的 MR12 模板。段位、目标和每日时间都能修改。</p>
              <button className="primary" disabled={!repo} onClick={() => void create(true)}>
                使用 MR12 模板创建档案
              </button>
              <button disabled={!repo} onClick={() => void create(false)}>
                从空白档案开始
              </button>
              <button onClick={() => navigate('backup')}>我有旧存档，先预览导入</button>
            </section>
          ) : (
            <Suspense fallback={<div className="panel">正在按需载入模块…</div>}>
              {page === 'console' && (
                <SessionConsolePage
                  db={repo?.db}
                  profile={profile}
                  catalog={catalog}
                  actionCatalogs={{goals: allGoals, weapons: weaponCatalog, crafting, syndicates, resources}}
                  worldState={worldState}
                  worldStateLoading={worldStateLoading}
                  worldStateError={worldStateError}
                  online={online}
                  busy={pending > 0}
                  pinnedTargets={pinnedTargets}
                  onRemovePinnedTarget={unpinWikiTarget}
                  onOpenWiki={target => openWiki(target ? pinnedWikiFocus(target) : undefined)}
                  onOpenWikiQuery={query => openWiki({query})}
                  onBumpMasteryRank={bumpMasteryRank}
                  onSyncWorldState={() => void syncWorldState()}
                  onNavigate={navigateFromConsole}
                  onCreateProfile={template => void create(template)}
                />
              )}
              {page === 'wiki' && (
                <LiveWikiPage
                  key={wikiRequest.key}
                  initialFocus={wikiRequest.focus}
                  db={repo?.db}
                  online={online}
                  worldState={worldState}
                  onRefreshWorldState={() => syncWorldState()}
                  pinnedIds={pinnedIds}
                  onPinTarget={pinWikiTarget}
                  onUnpinTarget={unpinWikiTarget}
                  onOpenConsole={() => navigate('console')}
                />
              )}
              {profile && page === 'assistant' && (
                <GoalAssistant
                  key={profile.id + String(assistantGoal)}
                  goals={allGoals}
                  syndicates={syndicates}
                  openShared={() => navigate('crafting')}
                  openBackup={() => navigate('backup')}
                  openSyndicate={id => {
                    setSyndicateId(id);
                    navigate('syndicates');
                  }}
                  weapons={weaponCatalog}
                  crafting={crafting}
                  resources={resources}
                  openCraft={id => {
                    setRecipeId(id);
                    navigate('crafting');
                  }}
                  openMaterial={(id, source) => openMaterial(id, source, 'assistant')}
                  profile={profile}
                  profiles={profiles}
                  initialGoalId={assistantGoal}
                  busy={pending > 0}
                  load={id => repo!.get(id)}
                  applyDraft={applyDraft}
                  mutate={mutate}
                  onError={setError}
                  openTree={id => {
                    setTreeTarget(id);
                    navigate('tree');
                  }}
                />
              )}
              {profile && page === 'tree' && (
                <TechTree
                  key={treeTarget}
                  catalog={catalog}
                  profile={profile}
                  mutate={mutate}
                  initialNodeId={treeTarget}
                  goals={goalCatalog}
                  openGoal={id => {
                    setAssistantGoal(id);
                    navigate('assistant');
                  }}
                />
              )}
              {profile && page === 'profile' && (
                <ProfilePanel
                  profile={profile}
                  catalog={catalog}
                  mutate={mutate}
                  onError={setError}
                  resourceNames={resourceNames}
                />
              )}
              {page === 'relics' && (
                <RelicsPage
                  key={relicFocus?.key ?? 'default'}
                  catalog={provider.getRelicCatalog()}
                  checks={provider.getRelicSourceChecks?.()}
                  equipment={provider.getPrimeEquipmentCatalog?.()}
                  initialFocus={relicFocus?.focus}
                />
              )}
              {page === 'materials' && (
                <MaterialsPage
                  key={String(profile?.id) + String(materialContext?.id ?? materialDirectId)}
                  catalog={resources}
                  profile={profile}
                  initialId={materialContext?.id ?? materialDirectId}
                  reference={materialReference}
                  returnToSyndicate={
                    materialContext?.profileId === profile?.id && materialContext?.from === 'syndicates'
                      ? () => navigate('syndicates')
                      : undefined
                  }
                  returnToCrafting={
                    materialContext?.profileId === profile?.id && materialContext?.from === 'crafting'
                      ? () => navigate('crafting')
                      : undefined
                  }
                  mutate={mutate}
                  onError={setError}
                />
              )}
              {page === 'crafting' && (
                <CraftingPage
                  key={String(profile?.id) + String(recipeId)}
                  catalog={crafting}
                  syndicates={syndicates}
                  resources={resources}
                  weapons={weaponCatalog}
                  goals={goalCatalog}
                  profile={profile}
                  initialId={recipeId}
                  busy={pending > 0}
                  mutate={mutate}
                  onError={setError}
                  openMaterial={openMaterial}
                  create={() => void create(false)}
                />
              )}
              {page === 'syndicates' && (
                <SyndicatePage
                  key={String(profile?.id) + String(syndicateId)}
                  catalog={syndicates}
                  resources={resources}
                  profile={profile}
                  initialId={syndicateId}
                  busy={pending > 0}
                  mutate={mutate}
                  onError={setError}
                  openMaterial={(id, source) => openMaterial(id, source, 'syndicates')}
                  create={() => void create(false)}
                  ready={!!repo}
                />
              )}
              {repo && page === 'backup' && (
                <BackupPanel
                  provider={provider}
                  repo={repo}
                  profiles={profiles}
                  active={profile}
                  onError={setError}
                  onRestored={p => {
                    void refresh(repo).then(() => {
                      setActive(p.id);
                      setMessage('导入完成，已保存到此设备');
                      channel.current?.postMessage('changed');
                    });
                  }}
                />
              )}
              {profile && page === 'log' && (
                <section className="log-page">
                  <div className="section-heading">
                    <div>
                      <p className="eyebrow">行动轨迹 / 原时间与顺序保留</p>
                      <h2>行动日志</h2>
                    </div>
                    <span>{profile.events.length} 条</span>
                  </div>
                  {profile.events.length ? (
                    profile.events.map((e, i) => (
                      <article className="log-row" key={i}>
                        <time>{e.time}</time>
                        <p>{e.text}</p>
                      </article>
                    ))
                  ) : (
                    <div className="panel empty">还没有记录。更新节点或档案后会出现在这里。</div>
                  )}
                </section>
              )}
            </Suspense>
          )}
        </div>

        <GlobalSearchModal
          open={searchOpen}
          sources={{
            catalog,
            goals: allGoals,
            weapons: weaponCatalog,
            resources,
            crafting,
            syndicates,
            relics: provider.getRelicCatalog(),
            equipment: provider.getPrimeEquipmentCatalog?.(),
            profile,
            worldState,
            activityReviews,
          }}
          onClose={() => setSearchOpen(false)}
          onSelect={navigateFromSearch}
          onOpenWiki={query => {
            if (hasUnsavedForm()) {
              setError('全局搜索跳转未执行：当前页面有未保存表单，请先保存或放弃后再跳转。输入已保留。');
              return;
            }
            openWiki({query});
          }}
        />
        <footer>
          天诺星图 · 手机副屏与本地行动台 <span>中文优先 / 你的数据由你保管</span>
        </footer>
      </main>
    </div>
  );
}
