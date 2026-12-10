/**
 * Static Arbitration hourly rotation resolver.
 * Binary-search and schedule slicing algorithms adapted from Warframe Nexus
 * (https://github.com/zjm960929/warframe-nexus, MIT License, Copyright (c) 2026 ZJM).
 */
import {translateFaction,translateMissionType} from './worldstate';

export const ARBITRATION_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const ROLLING_WINDOW_PAST_SEC = 2 * 3600;
const ROLLING_WINDOW_FUTURE_SEC = 30 * 24 * 3600;

export interface ArbitrationNodeMeta {
  name: string;
  type: string;
  typeKey?: string;
  faction: string;
  factionKey?: string;
}

export interface ArbitrationScheduleSnapshot {
  schemaVersion: 1;
  fetchedAt: string;
  expiresAt: string;
  sourceBase: string;
  entries: Array<[number, string]>;
  nodeMeta: Record<string, ArbitrationNodeMeta>;
}

export interface ArbitrationSlot {
  nodeKey: string;
  nodeName: string;
  missionTypeRaw: string;
  missionTypeZh: string;
  factionRaw: string;
  factionZh: string;
  activation: string;
  expiry: string;
  remainingMs: number;
  status: 'past' | 'current' | 'upcoming';
  isFarmFriendly: boolean;
}

function localizeArbitrationMissionType(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '未知任务';
  if (/^Dark Sector\s+/i.test(trimmed)) {
    const base = trimmed.replace(/^Dark Sector\s+/i, '');
    return `黑暗地带 · ${translateMissionType(base)}`;
  }
  return translateMissionType(trimmed);
}

/**
 * Parses `<unix_timestamp>,<nodeKey>` lines and optionally trims to a rolling 30-day window
 * so phone IndexedDB stays lightweight (~25 KB instead of ~960 KB).
 */
export function parseArbitrationCsv(
  text: string,
  options: {nowMs?: number; trimWindow?: boolean} = {},
): Array<[number, string]> {
  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  const minSec = options.trimWindow ? nowSec - ROLLING_WINDOW_PAST_SEC : -Infinity;
  const maxSec = options.trimWindow ? nowSec + ROLLING_WINDOW_FUTURE_SEC : Infinity;

  const entries: Array<[number, string]> = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const comma = trimmed.indexOf(',');
    if (comma < 0) continue;
    const start = Number(trimmed.slice(0, comma));
    const nodeKey = trimmed.slice(comma + 1).trim();
    if (!Number.isFinite(start) || !nodeKey) continue;
    if (start < minSec || start > maxSec) continue;
    entries.push([start, nodeKey]);
  }
  entries.sort((a, b) => a[0] - b[0]);
  return entries;
}

function buildSlot(
  startSec: number,
  nodeKey: string,
  nodeMeta: Record<string, ArbitrationNodeMeta>,
  nowMs: number,
): ArbitrationSlot {
  const meta = nodeMeta[nodeKey];
  const activationMs = startSec * 1000;
  const expiryMs = activationMs + 3_600_000;
  const status: ArbitrationSlot['status'] =
    nowMs >= expiryMs ? 'past' : nowMs >= activationMs ? 'current' : 'upcoming';
  const missionTypeRaw = meta?.type ?? 'Unknown';
  const factionRaw = meta?.faction ?? 'Unknown';
  const isFarmFriendly =
    /(defense|interception|excavation|disruption)/i.test(missionTypeRaw) &&
    /infest/i.test(factionRaw);

  return {
    nodeKey,
    nodeName: meta?.name ?? nodeKey,
    missionTypeRaw,
    missionTypeZh: localizeArbitrationMissionType(missionTypeRaw),
    factionRaw,
    factionZh: factionRaw === 'Unknown' ? '未知派系' : translateFaction(factionRaw),
    activation: new Date(activationMs).toISOString(),
    expiry: new Date(expiryMs).toISOString(),
    remainingMs: Math.max(0, expiryMs - nowMs),
    status,
    isFarmFriendly,
  };
}

export function resolveArbitration(
  schedule: ArbitrationScheduleSnapshot | null,
  nowMs = Date.now(),
  upcomingCount = 4,
): {current: ArbitrationSlot | null; next: ArbitrationSlot | null; upcoming: ArbitrationSlot[]} | null {
  if (!schedule || schedule.entries.length === 0) return null;
  const entries = schedule.entries;
  const nowSec = Math.floor(nowMs / 1000);

  let low = 0;
  let high = entries.length - 1;
  let index = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (entries[mid][0] <= nowSec) {
      index = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  let current: ArbitrationSlot | null = null;
  let currentIndex = -1;
  if (index >= 0 && nowSec < entries[index][0] + 3600) {
    current = buildSlot(entries[index][0], entries[index][1], schedule.nodeMeta, nowMs);
    currentIndex = index;
  }

  const nextIndex =
    currentIndex >= 0
      ? currentIndex + 1
      : entries.findIndex(([start]) => start > nowSec);
  const next =
    nextIndex >= 0 && nextIndex < entries.length
      ? buildSlot(entries[nextIndex][0], entries[nextIndex][1], schedule.nodeMeta, nowMs)
      : null;

  const upcoming: ArbitrationSlot[] = [];
  let cursor = nextIndex >= 0 ? nextIndex + 1 : -1;
  while (cursor >= 0 && cursor < entries.length && upcoming.length < upcomingCount) {
    upcoming.push(buildSlot(entries[cursor][0], entries[cursor][1], schedule.nodeMeta, nowMs));
    cursor += 1;
  }

  return {current, next, upcoming};
}

export function getArbitrationRange(
  schedule: ArbitrationScheduleSnapshot | null,
  startMs: number,
  endMs: number,
  nowMs = Date.now(),
): ArbitrationSlot[] {
  if (!schedule || schedule.entries.length === 0) return [];
  const entries = schedule.entries;

  let low = 0;
  let high = entries.length - 1;
  let index = entries.length;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (entries[mid][0] * 1000 + 3_600_000 > startMs) {
      index = mid;
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }

  const slots: ArbitrationSlot[] = [];
  for (let i = index; i < entries.length; i += 1) {
    const [startSec, nodeKey] = entries[i];
    const activationMs = startSec * 1000;
    if (activationMs >= endMs) break;
    if (activationMs + 3_600_000 <= startMs) continue;
    slots.push(buildSlot(startSec, nodeKey, schedule.nodeMeta, nowMs));
  }
  return slots;
}

export type ArbitrationMissionFilter =
  | 'all'
  | 'farm'
  | 'defense'
  | 'survival'
  | 'interception'
  | 'excavation'
  | 'disruption';

export type ArbitrationFactionFilter = 'all' | 'infested' | 'grineer' | 'corpus' | 'orokin';

export function filterArbitrationSlots(
  slots: ArbitrationSlot[],
  missionFilter: ArbitrationMissionFilter = 'all',
  factionFilter: ArbitrationFactionFilter = 'all',
): ArbitrationSlot[] {
  return slots.filter(slot => {
    if (missionFilter === 'farm' && !slot.isFarmFriendly) return false;
    if (missionFilter !== 'all' && missionFilter !== 'farm') {
      if (!slot.missionTypeRaw.toLowerCase().includes(missionFilter)) return false;
    }
    if (factionFilter !== 'all') {
      if (!slot.factionRaw.toLowerCase().includes(factionFilter)) return false;
    }
    return true;
  });
}
