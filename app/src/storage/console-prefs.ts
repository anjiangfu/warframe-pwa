import type {ResetTodoCompletionMap} from '../domain/reset-todos';

export const RESET_TODOS_STORAGE_KEY = 'tenno-reset-todos:v1';
export const CONSOLE_LAYOUT_STORAGE_KEY = 'tenno-console-layout:v1';
export const THEME_STORAGE_KEY = 'tenno-theme:v1';

export type ThemeMode = 'auto' | 'dark' | 'light';

export type ConsoleSectionId = 'todos' | 'rotations' | 'worldstate' | 'candidates';

export const DEFAULT_CONSOLE_ORDER: ConsoleSectionId[] = [
  'todos',
  'rotations',
  'worldstate',
  'candidates',
];

export const CONSOLE_SECTION_LABELS: Record<ConsoleSectionId, string> = {
  todos: '自动重置待办（每日/每周）',
  rotations: '本周轮换与土豆入侵（回廊/钢铁/科研）',
  worldstate: '实时世界状态快览（周期/商人/裂隙）',
  candidates: '自选目标与行动候选池',
};

export interface ConsoleLayoutPrefs {
  order: ConsoleSectionId[];
  hidden: ConsoleSectionId[];
  hideCompletedTodos: boolean;
}

export function defaultConsoleLayout(): ConsoleLayoutPrefs {
  return {
    order: [...DEFAULT_CONSOLE_ORDER],
    hidden: [],
    hideCompletedTodos: false,
  };
}

export function loadResetTodoState(): ResetTodoCompletionMap {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(RESET_TODOS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: ResetTodoCompletionMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveResetTodoState(map: ResetTodoCompletionMap): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(RESET_TODOS_STORAGE_KEY, JSON.stringify(map));
}

export function loadConsoleLayout(): ConsoleLayoutPrefs {
  try {
    if (typeof localStorage === 'undefined') return defaultConsoleLayout();
    const raw = localStorage.getItem(CONSOLE_LAYOUT_STORAGE_KEY);
    if (!raw) return defaultConsoleLayout();
    const parsed = JSON.parse(raw) as Partial<ConsoleLayoutPrefs>;
    const validSet = new Set<ConsoleSectionId>(DEFAULT_CONSOLE_ORDER);
    const rawOrder = Array.isArray(parsed.order)
      ? parsed.order.filter((id): id is ConsoleSectionId => validSet.has(id as ConsoleSectionId))
      : [];
    const dedupOrder = [...new Set([...rawOrder, ...DEFAULT_CONSOLE_ORDER])];
    const hidden = Array.isArray(parsed.hidden)
      ? [...new Set(parsed.hidden.filter((id): id is ConsoleSectionId => validSet.has(id as ConsoleSectionId)))]
      : [];
    return {
      order: dedupOrder,
      hidden,
      hideCompletedTodos: Boolean(parsed.hideCompletedTodos),
    };
  } catch {
    return defaultConsoleLayout();
  }
}

export function saveConsoleLayout(prefs: ConsoleLayoutPrefs): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(CONSOLE_LAYOUT_STORAGE_KEY, JSON.stringify(prefs));
}

export function loadThemeMode(): ThemeMode {
  try {
    if (typeof localStorage === 'undefined') return 'auto';
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'light' || raw === 'dark' || raw === 'auto' ? raw : 'auto';
  } catch {
    return 'auto';
  }
}

export function applyThemeMode(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'auto') {
    const prefersLight =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: light)').matches;
    root.setAttribute('data-theme', prefersLight ? 'light' : 'dark');
  } else {
    root.setAttribute('data-theme', mode);
  }
}

export function saveThemeMode(mode: ThemeMode): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  }
  applyThemeMode(mode);
}
