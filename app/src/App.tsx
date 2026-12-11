import {Suspense,lazy,useEffect,useRef,useState} from 'react';
import {MinimalCatalogProvider} from './catalog/minimal-provider';
import type {ActionCatalogs} from './domain/actions';
import type {ProfileDocument} from './domain/model';
import type {ConsoleNavTarget} from './domain/session-planner';
import {pinnedWikiFocus,type WikiFocus} from './domain/wiki-navigation';
import {getCacheFreshness,type WorldStateSnapshot} from './domain/worldstate';
import type {BuildsHubFocus,BuildsHubTab} from './features/BuildsHubPage';
import type {ModernSearchTarget} from './features/GlobalSearchModal';
import type {WikiTabId} from './features/LiveWikiPage';
import type {RivenPrefill} from './features/RivenEvaluatorPanel';
import {SessionConsolePage} from './features/SessionConsolePage';
import {UpdateNotice} from './pwa/UpdateNotice';
import {applyThemeMode,loadThemeMode,saveThemeMode,type ThemeMode} from './storage/console-prefs';
import {openDatabase,Repository} from './storage/db';
import {newProfile} from './storage/imports';
import {clearLiveWikiCache} from './storage/live-wiki-cache';
import {
  addPinnedTarget,
  loadPinnedTargets,
  removePinnedTarget,
  type PinnedWikiTarget,
} from './storage/pinned-targets-store';
import {fetchAndCacheWorldState,loadWorldStateCache} from './storage/worldstate-cache';

const LiveWikiPage = lazy(() =>
  import('./features/LiveWikiPage').then(m => ({default: m.LiveWikiPage})),
);
const BuildsHubPage = lazy(() =>
  import('./features/BuildsHubPage').then(m => ({default: m.BuildsHubPage})),
);
const GlobalSearchModal = lazy(() =>
  import('./features/GlobalSearchModal').then(m => ({default: m.GlobalSearchModal})),
);
const ProfilePanel = lazy(() =>
  import('./features/ProfilePanel').then(m => ({default: m.ProfilePanel})),
);
const BackupPanel = lazy(() =>
  import('./features/BackupPanel').then(m => ({default: m.BackupPanel})),
);

const provider = new MinimalCatalogProvider();
const catalog = provider.getCatalog();

// Lightweight empty action catalog so the Action Console runs 100% on live worldstate & user pins
// without bundling ~374 KB of retired legacy MR12 JSON snapshots.
const EMPTY_ACTION_CATALOGS: ActionCatalogs = {
  goals: {catalogVersion: catalog.catalogVersion, goals: []},
  weapons: {catalogVersion: catalog.catalogVersion, sources: [], materials: [], acquisitions: [], weapons: []},
  crafting: {catalogVersion: catalog.catalogVersion, recipes: []},
  syndicates: {catalogVersion: catalog.catalogVersion, syndicates: []},
  resources: {catalogVersion: catalog.catalogVersion, sources: [], resources: [], acquisitions: []},
};

const primaryRoutes = [
  ['console', '行动台', '⏱', '行动台·世界'],
  ['wiki', '全能速查', '⌕', '全能速查'],
  ['builds', '配卡与玩法', '🎯', '配卡与玩法'],
  ['profile', '我的', '▤', '档案与缓存'],
] as const;

const THEME_LABELS: Array<[ThemeMode, string]> = [
  ['auto', '自动'],
  ['dark', '深色'],
  ['light', '浅色'],
];

function normalizeRoute(rawHash: string): string {
  const id = rawHash.replace(/^#/, '').trim() || 'console';
  if (id === 'console' || id === 'wiki' || id === 'builds' || id === 'profile' || id === 'backup' || id === 'log') {
    return id;
  }
  // Smoothly redirect any bookmarked retired legacy routes to their modern replacements
  if (id === 'relics' || id === 'materials' || id === 'crafting') return 'wiki';
  if (id === 'tree' || id === 'assistant' || id === 'syndicates') return 'builds';
  return 'console';
}

interface WikiRequestState {
  key: number;
  focus?: WikiFocus;
  tab?: WikiTabId;
  rivenPrefill?: RivenPrefill | null;
  helminthQuery?: string;
}

export function App() {
  const [wikiRequest, setWikiRequest] = useState<WikiRequestState>({key: 0});
  const [buildsFocus, setBuildsFocus] = useState<BuildsHubFocus | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pinnedTargets, setPinnedTargets] = useState<PinnedWikiTarget[]>([]);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [repo, setRepo] = useState<Repository>();
  const [profiles, setProfiles] = useState<ProfileDocument[]>([]);
  const [active, setActive] = useState('');
  const [page, setPage] = useState(() => normalizeRoute(location.hash));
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
        const [cachedWorld, savedPins] = await Promise.all([
          loadWorldStateCache(db),
          loadPinnedTargets(db),
        ]);
        if (!disposed && cachedWorld) setWorldState(cachedWorld);
        if (!disposed) setPinnedTargets(savedPins);
        setMessage('本地档案就绪');
        c.onmessage = () => {
          void queue.current
            .then(() => {
              const dirty =
                !!document.querySelector('form[data-dirty=true]') ||
                [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('form input:not([type=checkbox]),form textarea')].some(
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
    const hash = () => setPage(normalizeRoute(location.hash));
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
  function hasUnsavedForm() {
    return (
      !!document.querySelector('form[data-dirty=true]') ||
      [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('form input:not([type=checkbox]),form textarea')].some(
        el => el.type !== 'file' && el.value !== el.defaultValue,
      )
    );
  }
  function navigate(to: string) {
    const next = normalizeRoute(to);
    location.hash = next;
    setPage(next);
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
  function openWiki(focus?: WikiFocus, tab: WikiTabId = 'items', rivenPrefill: RivenPrefill | null = null, helminthQuery = '') {
    setWikiRequest(prev => ({key: prev.key + 1, focus, tab, rivenPrefill, helminthQuery}));
    navigate('wiki');
  }
  function openBuilds(target: {tab: BuildsHubTab; query?: string; keepMode?: 'keep' | 'builds'}) {
    setBuildsFocus(prev => ({
      tab: target.tab,
      query: target.query,
      keepMode: target.keepMode,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
    navigate('builds');
  }
  function openRivenFromBuilds(prefill: RivenPrefill) {
    openWiki(undefined, 'riven', prefill);
  }
  function navigateFromConsole(target: ConsoleNavTarget) {
    if (target.page === 'backup') {
      navigate('backup');
    } else if (target.page === 'builds' || target.page === 'tree' || target.page === 'assistant' || target.page === 'syndicates') {
      navigate('builds');
    } else {
      navigate('wiki');
    }
  }
  function navigateFromSearch(target: ModernSearchTarget) {
    if (hasUnsavedForm()) {
      setError('全局搜索跳转未执行：当前页面有未保存表单，请先保存或放弃后再跳转。输入已保留。');
      return;
    }
    if (target.page === 'builds') {
      openBuilds({tab: target.tab, query: target.query});
    } else if (target.page === 'wiki') {
      if (target.tab === 'helminth') {
        openWiki(undefined, 'helminth', null, target.query);
      } else {
        openWiki({query: target.query}, 'items');
      }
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

  const wsFreshness = getCacheFreshness(worldState?.meta);
  const wsStatusText =
    wsFreshness === 'fresh' && worldState
      ? `动态资料：已同步 ${new Date(worldState.meta.fetchedAt).toLocaleTimeString('zh-CN', {hour: '2-digit', minute: '2-digit', hour12: false})}`
      : wsFreshness === 'stale'
        ? '动态资料：缓存可能已过期'
        : '动态资料：尚未同步';
  const onMinePage = page === 'profile' || page === 'backup' || page === 'log';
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
          <p>{pinnedTargets.length} 个行动台置顶目标</p>
        </div>

        <nav aria-label="主导航">
          {primaryRoutes.map(([id, shortTitle, icon, label]) => {
            const isActive = id === 'profile' ? onMinePage : page === id;
            return (
              <button
                key={id}
                aria-label={label}
                className={isActive ? 'active' : ''}
                data-testid={`nav-${id}`}
                onClick={() => navigate(id)}
              >
                <span>{icon}</span>
                {shortTitle}
                <i>↗</i>
              </button>
            );
          })}
        </nav>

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
            <p className="eyebrow">TENNO / 轻量手机副屏终端</p>
            <h1>把下一步，变成自己的路线。</h1>
            <p>电脑游玩时的第二屏：实时世界状态、全游戏速查与紫卡鉴别、全武器/战甲/同伴配卡与教学。</p>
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
              onClick={() => setSearchOpen(true)}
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
          <span>按需分包轻量化 · 个人档案在本机</span>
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
                ▤ 账号档案与缓存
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
                <button
                  type="button"
                  role="tab"
                  aria-selected={page === 'log'}
                  onClick={() => navigate('log')}
                >
                  ≡ 行动日志（{profile.events.length}）
                </button>
              )}
            </div>
          )}

          {!profile && !['console', 'wiki', 'builds', 'backup'].includes(page) ? (
            <section className="welcome panel">
              <div className="welcome-symbol">✦</div>
              <p className="eyebrow">本地个人档案</p>
              <h2>创建一个属于你的本地档案</h2>
              <p>所有记录仅保存在当前浏览器，支持随时导出 JSON 备份。段位、目标和主力战甲可随时修改。</p>
              <button className="primary" disabled={!repo} onClick={() => void create(true)}>
                快速创建个人档案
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
                  actionCatalogs={EMPTY_ACTION_CATALOGS}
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
                  initialTab={wikiRequest.tab}
                  initialRivenPrefill={wikiRequest.rivenPrefill}
                  initialHelminthQuery={wikiRequest.helminthQuery}
                  db={repo?.db}
                  online={online}
                  worldState={worldState}
                  onRefreshWorldState={() => syncWorldState()}
                  pinnedIds={pinnedIds}
                  onPinTarget={pinWikiTarget}
                  onUnpinTarget={unpinWikiTarget}
                  onOpenConsole={() => navigate('console')}
                  onOpenBuilds={openBuilds}
                />
              )}
              {page === 'builds' && (
                <BuildsHubPage
                  initialFocus={buildsFocus}
                  worldState={worldState}
                  online={online}
                  onRefreshPatchData={async () => {
                    await clearLiveWikiCache(repo?.db);
                    if (online) await syncWorldState();
                  }}
                  onLookupWiki={query => openWiki({query})}
                  onOpenRiven={openRivenFromBuilds}
                />
              )}
              {profile && page === 'profile' && (
                <ProfilePanel
                  profile={profile}
                  catalog={catalog}
                  db={repo?.db}
                  mutate={mutate}
                  onError={setError}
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
                    <div className="panel empty">还没有记录。更新档案后会出现在这里。</div>
                  )}
                </section>
              )}
            </Suspense>
          )}
        </div>

        {searchOpen && (
          <Suspense fallback={null}>
            <GlobalSearchModal
              open={searchOpen}
              worldState={worldState}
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
          </Suspense>
        )}

        <footer>
          天诺星图 · 手机副屏与本地行动台 <span>中文优先 / 你的数据由你保管</span>
        </footer>
      </main>
    </div>
  );
}
