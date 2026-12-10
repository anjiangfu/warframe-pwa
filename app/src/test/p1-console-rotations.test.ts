import {describe,expect,it} from 'vitest';
import {parseWorldStatePayload} from '../domain/worldstate';
import {
  buildResetTodos,
  getSortieCycleKey,
  getUtcDailyKey,
  getUtcWeeklyKey,
  isTodoCompleted,
  toggleTodoCompletion,
} from '../domain/reset-todos';

describe('P1 WorldState weekly rotations & high-value invasions', () => {
  it('parses duviri circuit, steel path shop, archimedeas, calendar, and sorts high-value invasions first', () => {
    const raw = {
      timestamp: '2026-12-10T02:00:00.000Z',
      duviriCycle: {
        state: 'sorrow',
        expiry: '2026-12-10T04:00:00.000Z',
        choices: [
          {category: 'normal', choices: ['Loki', 'Mag', 'Rhino']},
          {category: 'hard', choices: ['AckAndBrunt', 'Burston', 'Soma']},
        ],
      },
      steelPath: {
        currentReward: {name: 'Umbra Forma Blueprint', cost: 150},
        expiry: '2026-12-13T23:59:59.000Z',
        incursions: {expiry: '2026-12-10T23:59:59.000Z'},
        rotation: [
          {name: 'Umbra Forma Blueprint', cost: 150},
          {name: '50,000 Kuva', cost: 55},
        ],
      },
      archimedeas: [
        {
          id: 'arc-lab',
          type: 'C T_ L A B',
          expiry: '2026-12-14T00:00:00.000Z',
          missions: [
            {
              faction: 'The Murmur',
              missionType: 'Defense',
              deviation: {name: 'Glyph Inflation'},
            },
          ],
        },
        {
          id: 'arc-hex',
          typeKey: 'CT_HEX',
          expiry: '2026-12-14T00:00:00.000Z',
          missions: [{faction: 'Scaldra', missionType: 'Extermination'}],
        },
      ],
      invasions: [
        {
          id: 'inv-normal',
          node: 'Thon (Ceres)',
          desc: 'Corpus Siege',
          completed: false,
          completion: 62,
          attacker: {faction: 'Corpus', reward: {countedItems: [{type: 'Fieldron', count: 3}]}},
          defender: {faction: 'Grineer', reward: {countedItems: [{type: 'Detonite Injector', count: 3}]}},
          rewardTypes: ['fieldron', 'detonite'],
        },
        {
          id: 'inv-potato',
          node: 'Naga (Sedna)',
          desc: 'Corpus Siege',
          completed: false,
          completion: 24,
          attacker: {faction: 'Corpus', reward: {countedItems: [{type: 'Orokin Catalyst Blueprint', count: 1}]}},
          defender: {faction: 'Grineer', reward: {countedItems: [{type: 'Orokin Reactor Blueprint', count: 1}]}},
          rewardTypes: ['catalyst', 'reactor'],
        },
      ],
      calendar: {
        season: 'Fall',
        expiry: '2026-12-14T00:00:00.000Z',
      },
    };

    const snap = parseWorldStatePayload(raw, '2026-12-10T02:00:00.000Z');
    expect(snap.duviriCircuit?.normalWarframes).toContain('Rhino（犀牛）');
    expect(snap.duviriCircuit?.steelPathIncarnons.some(s => s.includes('伯斯顿') && s.includes('Burston'))).toBe(true);
    expect(snap.steelPath?.currentRewardZh).toContain('暗影 Forma 蓝图');
    expect(snap.steelPath?.rotation).toHaveLength(2);
    expect(snap.archimedeas).toHaveLength(2);
    expect(snap.archimedeas?.[0].labelZh).toContain('深层科研');
    expect(snap.archimedeas?.[1].labelZh).toContain('时光科研');
    expect(snap.invasions?.[0].id).toBe('inv-potato');
    expect(snap.invasions?.[0].highValue).toBe(true);
    expect(snap.invasions?.[0].attackerRewards[0]).toContain('蓝土豆');
    expect(snap.calendar?.seasonZh).toBe('秋季（Fall）');
  });
});

describe('P1 UTC auto-resetting daily and weekly todos', () => {
  it('computes UTC daily, weekly Monday 00:00, and Sortie 17:00 reset boundaries accurately', () => {
    const sunLate = Date.parse('2026-12-13T23:55:00.000Z'); // Sunday 23:55 UTC
    const monEarly = Date.parse('2026-12-14T00:05:00.000Z'); // Monday 00:05 UTC

    expect(getUtcDailyKey(sunLate)).toBe('2026-12-13');
    expect(getUtcDailyKey(monEarly)).toBe('2026-12-14');
    expect(getUtcWeeklyKey(sunLate)).toBe('2026-12-07');
    expect(getUtcWeeklyKey(monEarly)).toBe('2026-12-14');

    const beforeSortieReset = Date.parse('2026-12-10T16:50:00.000Z');
    const afterSortieReset = Date.parse('2026-12-10T17:05:00.000Z');
    expect(getSortieCycleKey(beforeSortieReset)).not.toBe(getSortieCycleKey(afterSortieReset));
  });

  it('preserves Sortie and Archon Hunt completion across worldstate sync within the same UTC cycle', () => {
    const nowMs = Date.parse('2026-12-10T10:00:00.000Z');
    const unsynced = buildResetTodos(null, nowMs);
    const sortieBefore = unsynced.find(t => t.id === 'daily-sortie')!;
    const archonBefore = unsynced.find(t => t.id === 'weekly-archon')!;

    let saved = toggleTodoCompletion({}, sortieBefore);
    saved = toggleTodoCompletion(saved, archonBefore);

    const syncedSnap = parseWorldStatePayload(
      {
        timestamp: '2026-12-10T10:00:00.000Z',
        sortie: {
          boss: 'Sargas Ruk',
          faction: 'Grineer',
          expiry: '2026-12-10T17:00:00.000Z',
          variants: [{missionType: 'Capture', modifier: 'Fire', node: 'Saturn'}],
        },
        archonHunt: {
          boss: 'Archon Nira',
          faction: 'Narmer',
          expiry: '2026-12-14T00:00:00.000Z',
          missions: [{type: 'Extermination', node: 'Mars'}],
        },
      },
      '2026-12-10T10:00:00.000Z',
    );
    const syncedTodos = buildResetTodos(syncedSnap, nowMs);
    expect(isTodoCompleted(saved, syncedTodos.find(t => t.id === 'daily-sortie')!)).toBe(true);
    expect(isTodoCompleted(saved, syncedTodos.find(t => t.id === 'weekly-archon')!)).toBe(true);
  });

  it('auto-resets completed items once the next UTC day or week starts', () => {
    const sundayTodos = buildResetTodos(null, Date.parse('2026-12-13T23:50:00.000Z'));
    const dailyStanding = sundayTodos.find(t => t.id === 'daily-standing')!;
    const weeklyArchon = sundayTodos.find(t => t.id === 'weekly-archon')!;

    let saved = toggleTodoCompletion({}, dailyStanding);
    saved = toggleTodoCompletion(saved, weeklyArchon);

    expect(isTodoCompleted(saved, dailyStanding)).toBe(true);
    expect(isTodoCompleted(saved, weeklyArchon)).toBe(true);

    const mondayTodos = buildResetTodos(null, Date.parse('2026-12-14T00:05:00.000Z'));
    const monStanding = mondayTodos.find(t => t.id === 'daily-standing')!;
    const monArchon = mondayTodos.find(t => t.id === 'weekly-archon')!;

    expect(isTodoCompleted(saved, monStanding)).toBe(false);
    expect(isTodoCompleted(saved, monArchon)).toBe(false);
  });
});
