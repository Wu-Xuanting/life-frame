import { describe, expect, test } from 'bun:test';
import type { AppStatePayload, RealTask } from '@shared/framework';
import { emptySyncMeta, itemKey, mergeStates } from './mergeSync';

function makeState(tasks: RealTask[], serverTime = '2026-12-29T10:00:00.000Z'): AppStatePayload {
  return {
    settings: { focusDims: ['health'], userName: 'me', updatedAt: serverTime },
    tasks,
    anchors: [],
    anchorLogs: [],
    wishes: [],
    traces: [],
    serverTime,
  };
}

function makeTask(id: string, title: string, createdAt: string): RealTask {
  return {
    id,
    date: '2026-12-29',
    title,
    bucket: 'real',
    subcategory: 'work_money',
    proof: 'cross_off',
    done: false,
    artifactNote: '',
    createdAt,
  };
}

describe('mergeStates', () => {
  test('keeps concurrent additions from both devices', () => {
    const local = makeState([makeTask('a', 'Phone task', '2026-12-29T10:01:00.000Z')]);
    const remote = makeState([makeTask('b', 'PC task', '2026-12-29T10:02:00.000Z')]);

    const res = mergeStates(local, emptySyncMeta(), remote, emptySyncMeta());
    expect(res.state.tasks.map((t) => t.id).sort()).toEqual(['a', 'b']);
    expect(res.changedLocal).toBe(true);
    expect(res.changedRemote).toBe(true);
  });

  test('picks newer updatedAt on conflicting edit of same item', () => {
    const localMeta = emptySyncMeta();
    const remoteMeta = emptySyncMeta();
    localMeta.updatedAt[itemKey('task', 'c')] = '2026-12-29T10:05:00.000Z';
    remoteMeta.updatedAt[itemKey('task', 'c')] = '2026-12-29T10:02:00.000Z';

    const local = makeState([makeTask('c', 'Newer phone title', '2026-12-29T10:00:00.000Z')]);
    const remote = makeState([makeTask('c', 'Older PC title', '2026-12-29T10:00:00.000Z')]);

    const res = mergeStates(local, localMeta, remote, remoteMeta);
    expect(res.state.tasks).toHaveLength(1);
    expect(res.state.tasks[0].title).toBe('Newer phone title');
    expect(res.changedLocal).toBe(false);
    expect(res.changedRemote).toBe(true);
  });

  test('respects newer tombstone delete across devices', () => {
    const localMeta = emptySyncMeta();
    const remoteMeta = emptySyncMeta();
    localMeta.updatedAt[itemKey('task', 'd')] = '2026-12-29T10:00:00.000Z';
    remoteMeta.deletedAt[itemKey('task', 'd')] = '2026-12-29T10:10:00.000Z';
    remoteMeta.updatedAt[itemKey('task', 'd')] = '2026-12-29T10:10:00.000Z';

    const local = makeState([makeTask('d', 'To delete', '2026-12-29T10:00:00.000Z')]);
    const remote = makeState([]);

    const res = mergeStates(local, localMeta, remote, remoteMeta);
    expect(res.state.tasks).toHaveLength(0);
    expect(res.changedLocal).toBe(true);
    expect(res.meta.deletedAt[itemKey('task', 'd')]).toBe('2026-12-29T10:10:00.000Z');
  });

  test('allows newer edit to resurrect a deleted item', () => {
    const localMeta = emptySyncMeta();
    const remoteMeta = emptySyncMeta();
    localMeta.updatedAt[itemKey('task', 'e')] = '2026-12-29T10:15:00.000Z';
    remoteMeta.deletedAt[itemKey('task', 'e')] = '2026-12-29T10:10:00.000Z';

    const local = makeState([makeTask('e', 'Restored', '2026-12-29T10:00:00.000Z')]);
    const remote = makeState([]);

    const res = mergeStates(local, localMeta, remote, remoteMeta);
    expect(res.state.tasks).toHaveLength(1);
    expect(res.state.tasks[0].title).toBe('Restored');
    expect(res.meta.deletedAt[itemKey('task', 'e')]).toBeUndefined();
  });
});
