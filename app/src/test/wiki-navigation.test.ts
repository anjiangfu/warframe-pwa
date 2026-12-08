import {describe,expect,it} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {pinnedWikiFocus,selectWikiItemId} from '../domain/wiki-navigation';
import {LiveWikiPage} from '../features/LiveWikiPage';
import type {PinnedWikiTarget} from '../storage/pinned-targets-store';

const pin: PinnedWikiTarget = {
  id:'wiki:/Lotus/Powersuits/Rhino/Rhino',title:'犀牛（Rhino）',
  where:'金星',why:'刷取部件',whatNext:'铸造',addedAt:'2026-11-24',
};

describe('置顶目标与速查联动',()=>{
  it('从旧格式置顶记录提取可搜索名称并保留精确词条 ID，不修改存档',()=>{
    const before=structuredClone(pin);
    expect(pinnedWikiFocus(pin)).toEqual({query:'Rhino',itemId:'/Lotus/Powersuits/Rhino/Rhino'});
    expect(pin).toEqual(before);
    expect(pinnedWikiFocus({...pin,title:'托里德'}).query).toBe('托里德');
    expect(pinnedWikiFocus({...pin,title:'犀牛 (Rhino Prime)'}).query).toBe('Rhino Prime');
  });

  it('多结果时定位被点击的目标，未命中时退回首项，空结果不产生假词条',()=>{
    const items=[{id:'other'},{id:'/Lotus/Powersuits/Rhino/Rhino'}];
    expect(selectWikiItemId(items,pinnedWikiFocus(pin).itemId)).toBe(items[1].id);
    expect(selectWikiItemId(items,'missing')).toBe('other');
    expect(selectWikiItemId([],'missing')).toBe('');
  });

  it('带入查询并在查询完成前提供返回行动台与已置顶状态',()=>{
    const html=renderToStaticMarkup(createElement(LiveWikiPage,{
      online:false,pinnedIds:new Set([pin.id]),initialFocus:pinnedWikiFocus(pin),
      onPinTarget:()=>{},onUnpinTarget:()=>{},onOpenConsole:()=>{},
    }));
    expect(html).toContain('value="Rhino"');
    expect(html).toContain('返回行动台');
    expect(html).toContain('已置顶到行动台');
  });
});
