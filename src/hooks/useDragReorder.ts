import { useCallback, useLayoutEffect, useRef, useState } from 'react';

interface DragReorderState {
  draggingId: string | null;
  overId: string | null;
  startHandleProps: (id: string) => {
    onPointerDown: (e: React.PointerEvent) => void;
    onPointerMove: (e: React.PointerEvent) => void;
    onPointerUp: (e: React.PointerEvent) => void;
    onPointerCancel: (e: React.PointerEvent) => void;
    style: React.CSSProperties;
  };
  itemDataAttr: (id: string) => { 'data-reorder-id': string; 'data-reorder-group': string };
  getItemStyle: (id: string) => React.CSSProperties;
}

interface ItemRect {
  id: string;
  top: number;
  height: number;
  mid: number;
}

interface FlipSnapshot {
  droppedId: string;
  tops: Map<string, number>;
}

const SETTLE_MS = 260;
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Zero-dependency touch + mouse drag-to-reorder hook using Pointer Events.
 * Slides siblings by the dragged item's real height + gap, and runs a FLIP
 * settle transition on drop so items glide smoothly into place without snapping.
 */
export function useDragReorder(
  groupKey: string,
  ids: string[],
  onReorder: (nextIds: string[]) => void,
): DragReorderState {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [deltaY, setDeltaY] = useState<number>(0);
  const [dropTick, setDropTick] = useState<number>(0);

  const draggingRef = useRef<string | null>(null);
  const overRef = useRef<string | null>(null);
  const startYRef = useRef<number>(0);
  const rectsRef = useRef<ItemRect[]>([]);
  const dragStepRef = useRef<number>(0);
  const flipRef = useRef<FlipSnapshot | null>(null);
  const cleanupTimerRef = useRef<number | null>(null);
  const idsRef = useRef<string[]>(ids);
  idsRef.current = ids;

  const idsKey = ids.join('|');

  // After React commits the reordered (or canceled) DOM, smoothly FLIP every
  // item from its visual release position to its final resting slot.
  useLayoutEffect(() => {
    const snap = flipRef.current;
    if (!snap) return;
    flipRef.current = null;

    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }

    const els = Array.from(
      document.querySelectorAll<HTMLElement>(`[data-reorder-group="${groupKey}"]`),
    );

    // Strip any lingering/Tailwind transform transition BEFORE measuring pure layout tops
    // so `getBoundingClientRect()` is never polluted by an in-flight CSS transition.
    for (const el of els) {
      el.style.transition = 'none';
      el.style.transform = 'none';
    }
    if (els.length > 0) void els[0].offsetHeight;

    const animated: HTMLElement[] = [];

    for (const el of els) {
      const rid = el.getAttribute('data-reorder-id');
      if (!rid) continue;
      const prevTop = snap.tops.get(rid);
      if (prevTop === undefined) continue;
      const nextTop = el.getBoundingClientRect().top;
      const invertY = prevTop - nextTop;
      const isDropped = rid === snap.droppedId;

      if (Math.abs(invertY) < 2 && !isDropped) {
        el.style.transition = '';
        el.style.transform = '';
        continue;
      }

      const startY = Math.abs(invertY) < 2 ? 0 : invertY;
      el.style.transform = `translateY(${startY}px)${isDropped ? ' scale(1.015)' : ''}`;
      if (isDropped) {
        el.style.position = 'relative';
        el.style.zIndex = '20';
      }
      animated.push(el);
    }

    if (animated.length === 0) return;

    // Force reflow so the inverted start position is committed before transitioning.
    void animated[0].offsetHeight;

    for (const el of animated) {
      el.style.transition = `transform ${SETTLE_MS}ms ${EASE}`;
      el.style.transform = 'translateY(0px) scale(1)';
    }

    cleanupTimerRef.current = window.setTimeout(() => {
      for (const el of animated) {
        el.style.transition = '';
        el.style.transform = '';
        el.style.position = '';
        el.style.zIndex = '';
      }
      cleanupTimerRef.current = null;
    }, SETTLE_MS + 40);
  }, [idsKey, dropTick, groupKey]);

  const commitIfMoved = useCallback(() => {
    const src = draggingRef.current;
    const dst = overRef.current;
    if (!src) return;

    // Snapshot every item's current visual top BEFORE clearing drag state or reordering.
    const tops = new Map<string, number>();
    const els = Array.from(
      document.querySelectorAll<HTMLElement>(`[data-reorder-group="${groupKey}"]`),
    );
    for (const el of els) {
      const rid = el.getAttribute('data-reorder-id');
      if (rid) tops.set(rid, el.getBoundingClientRect().top);
    }
    flipRef.current = { droppedId: src, tops };

    draggingRef.current = null;
    overRef.current = null;
    rectsRef.current = [];
    dragStepRef.current = 0;
    setDraggingId(null);
    setOverId(null);
    setDeltaY(0);
    setDropTick((t) => t + 1);

    if (!dst || src === dst) return;
    const cur = [...idsRef.current];
    const fromIdx = cur.indexOf(src);
    const toIdx = cur.indexOf(dst);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = cur.splice(fromIdx, 1);
    cur.splice(toIdx, 0, moved);
    onReorder(cur);
  }, [groupKey, onReorder]);

  const startHandleProps = useCallback(
    (id: string) => ({
      style: { touchAction: 'none' as const, cursor: 'grab' },
      onPointerDown: (e: React.PointerEvent) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        // Cancel any lingering settle animation before starting a new drag.
        const els = Array.from(
          document.querySelectorAll<HTMLElement>(`[data-reorder-group="${groupKey}"]`),
        );
        const rectById = new Map<string, ItemRect>();
        for (const el of els) {
          el.style.transition = '';
          el.style.transform = '';
          const rid = el.getAttribute('data-reorder-id');
          if (!rid) continue;
          const rect = el.getBoundingClientRect();
          rectById.set(rid, {
            id: rid,
            top: rect.top,
            height: rect.height,
            mid: rect.top + rect.height / 2,
          });
        }

        const ordered = idsRef.current
          .filter((rid) => rectById.has(rid))
          .map((rid) => rectById.get(rid)!);
        rectsRef.current = ordered;

        const dragged = rectById.get(id);
        let gap = 0;
        if (ordered.length >= 2) {
          const d = ordered[1].top - (ordered[0].top + ordered[0].height);
          if (d > 0 && d < 40) gap = d;
        }
        dragStepRef.current = dragged ? dragged.height + gap : 0;

        draggingRef.current = id;
        overRef.current = id;
        startYRef.current = e.clientY;
        setDraggingId(id);
        setOverId(id);
        setDeltaY(0);
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (!draggingRef.current) return;
        e.preventDefault();
        setDeltaY(e.clientY - startYRef.current);

        let bestId = draggingRef.current;
        let bestDist = Infinity;
        for (const r of rectsRef.current) {
          const dist = Math.abs(e.clientY - r.mid);
          if (dist < bestDist) {
            bestDist = dist;
            bestId = r.id;
          }
        }
        if (bestId !== overRef.current) {
          overRef.current = bestId;
          setOverId(bestId);
        }
      },
      onPointerUp: (e: React.PointerEvent) => {
        if (!draggingRef.current) return;
        e.stopPropagation();
        commitIfMoved();
      },
      onPointerCancel: () => {
        if (!draggingRef.current) return;
        commitIfMoved();
      },
    }),
    [groupKey, commitIfMoved],
  );

  const itemDataAttr = useCallback(
    (id: string) => ({
      'data-reorder-id': id,
      'data-reorder-group': groupKey,
    }),
    [groupKey],
  );

  const getItemStyle = useCallback(
    (id: string): React.CSSProperties => {
      if (!draggingId) return {};
      if (id === draggingId) {
        return {
          transform: `translateY(${deltaY}px) scale(1.015)`,
          transition: 'box-shadow 180ms ease, opacity 180ms ease',
          position: 'relative',
          zIndex: 20,
        };
      }
      const fromIdx = ids.indexOf(draggingId);
      const toIdx = overId ? ids.indexOf(overId) : -1;
      const curIdx = ids.indexOf(id);
      if (fromIdx === -1 || toIdx === -1 || curIdx === -1) return {};

      const step = dragStepRef.current || 12;
      let shift = 0;
      if (fromIdx < toIdx && curIdx > fromIdx && curIdx <= toIdx) {
        shift = -step;
      } else if (fromIdx > toIdx && curIdx >= toIdx && curIdx < fromIdx) {
        shift = step;
      }
      return {
        transform: `translateY(${shift}px)`,
        transition: `transform 240ms ${EASE}`,
      };
    },
    [draggingId, overId, deltaY, ids],
  );

  return { draggingId, overId, startHandleProps, itemDataAttr, getItemStyle };
}
