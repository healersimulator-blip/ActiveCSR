/**
 * Permissions Module - §4 Data Model
 * 
 * Pure authorization function shared by host (enforcement) and client (UI gating).
 * Implements Foundry's default ownership rules.
 */

import type { CanContext, CanFunction, User, Doc, OwnershipLevel } from './types.js';

function getEffectiveOwnership(user: User, doc: Doc): OwnershipLevel {
  const userLevel = doc.ownership[user._id];
  if (userLevel !== undefined) return userLevel;
  return doc.ownership.default ?? 0;
}

export { getEffectiveOwnership };

function hasOwnershipLevel(user: User, doc: Doc | null, required: OwnershipLevel): boolean {
  if (!doc) return false;
  return getEffectiveOwnership(user, doc) >= required;
}

export function can(ctx: CanContext): boolean {
  const { user, action, doc, data } = ctx;

  if (user.system.role === 'GM') return true;

  if (!doc) {
    if (action === 'create') return canCreateWithoutDoc(user, data);
    return false;
  }

  switch (action) {
    case 'read': return canRead(user, doc);
    case 'update': return canUpdate(user, doc);
    case 'delete': return canDelete(user, doc);
    case 'create': return canCreate(user, doc, data);
    case 'order': return canOrder(user, doc);
    case 'observe': return canObserve(user, doc);
    default: return false;
  }
}

function canRead(user: User, doc: Doc): boolean {
  const effective = getEffectiveOwnership(user, doc);
  if (effective >= 2) return true;
  if (effective === 1) return getEffectiveOwnership(user, doc) >= 1;
  return false;
}

export function getLimitedFields(doc: Doc): string[] {
  const baseLimitedFields = ['_id', 'name', 'type', 'img', 'thumbnail'];
  switch (doc.type) {
    case 'Actor': return [...baseLimitedFields, 'system.actorType', 'system.prototypeToken'];
    case 'Item': return [...baseLimitedFields, 'system.itemType'];
    case 'Token': return [...baseLimitedFields, 'x', 'y', 'rotation', 'texture', 'tint'];
    default: return baseLimitedFields;
  }
}

function canUpdate(user: User, doc: Doc): boolean {
  if (user.system.role === 'ASSISTANT') return getEffectiveOwnership(user, doc) >= 2;
  return hasOwnershipLevel(user, doc, 3);
}

function canDelete(user: User, doc: Doc): boolean {
  if (user.system.role === 'ASSISTANT') return getEffectiveOwnership(user, doc) >= 3;
  return hasOwnershipLevel(user, doc, 3);
}

function canCreate(_user: User, _doc: Doc | null, data?: Partial<Doc>): boolean {
  if (!data) return false;
  return true;
}

function canCreateWithoutDoc(user: User, _data?: Partial<Doc>): boolean {
  if (user.system.role === 'GM' || user.system.role === 'ASSISTANT') return true;
  if (user.system.role === 'TRUSTED') return true;
  return false;
}

function canOrder(user: User, doc: Doc): boolean {
  if (user.system.role === 'GM') return true;
  if (user.system.role === 'ASSISTANT') return getEffectiveOwnership(user, doc) >= 2;
  if (doc.type === 'Unit' || doc.type === 'Army') return hasOwnershipLevel(user, doc, 3);
  return false;
}

function canObserve(user: User, doc: Doc): boolean {
  if (doc.type === 'Wall' || doc.type === 'Light') return true;
  if (doc.type === 'Token' && (doc as any).hidden) {
    return hasOwnershipLevel(user, doc, 3) || user.system.role === 'GM';
  }
  return getEffectiveOwnership(user, doc) >= 2;
}

export const canAuthorize: CanFunction = can;
export default can;
