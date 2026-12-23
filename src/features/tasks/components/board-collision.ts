import { closestCorners, pointerWithin, type CollisionDetection } from '@dnd-kit/core';

import { BOARD_COLUMNS } from '../hooks/use-board-drag';

const isColumn = (id: string | number): boolean => (BOARD_COLUMNS as readonly (string | number)[]).includes(id);

/**
 * What's under the mouse wins: a card if the pointer is on one, else its column.
 * closestCorners alone measured an EMPTY column (tall, corners far away) as
 * farther than the cards of the column being dragged from, so a drop into an
 * empty "in progress" snapped back to "open" (office report 2026-12-23).
 * Keyboard drags have no pointer and fall back to closestCorners.
 */
export const boardCollision: CollisionDetection = (args) => {
  const within = pointerWithin(args);
  if (within.length === 0) return closestCorners(args);
  const card = within.find((c) => !isColumn(c.id));
  return card ? [card] : within.slice(0, 1);
};
