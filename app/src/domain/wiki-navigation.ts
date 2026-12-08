import type {PinnedWikiTarget} from '../storage/pinned-targets-store';

export interface WikiFocus {
  query: string;
  itemId?: string;
}

export function pinnedWikiFocus(target: PinnedWikiTarget): WikiFocus {
  // Existing pins store a bilingual title; use its English name for WFCD lookup.
  const english = target.title.match(/[（(]([^（）()]+)[）)]\s*$/)?.[1];
  return {query: (english ?? target.title).trim(), itemId: target.id.replace(/^wiki:/, '')};
}

export function selectWikiItemId(items: ReadonlyArray<{id: string}>, preferredId?: string): string {
  return items.find(item => item.id === preferredId)?.id ?? items[0]?.id ?? '';
}
