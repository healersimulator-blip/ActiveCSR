/**
 * Mass Battle Basic - Reference RulesModule for strategic play
 * WHFB/KoW-like rules: move, shoot, melee, saves, wounds, morale/rout, simple supply attrition
 * 
 * This module runs inside the SimWorker sandbox with no DOM, no network, pure deterministic execution.
 */

import type {
  RulesModule,
  RulesSchema,
  RulesContext,
  UnitView,
  UnitProfile,
  ModelPool,
  Order,
  SimEvent,
  Forecast,
} from '../sim/types';

// ============================================================================
// Schema Definition
// ============================================================================

const schema: RulesSchema = {
  modelColumns: {
    // Base columns are in ModelPool base interface
    // Additional columns for this system:
    armorSave: { type: 'float32', default: 0 }, // 0-1, e.g., 0.66 for 6+ save
    wardSave: { type: 'float32', default: 0 },
    attackRange: { type: 'float32', default: 1 },
    attackStrength: { type: 'float32', default: 1 },
    attackSkill: { type: 'float32', default: 3 },
    movementSpeed: { type: 'float32', default: 4 },
    isShooting: { type: 'uint8', default: 0 },
    hasAttacked: { type: 'uint8', default: 0 },
  },
  unitTypes: {
    infantry: {
      name: 'Infantry',
      baseSize: 25,
      formationSlots: [[0, 0], [25, 0], [50, 0], [0, 25], [25, 25], [50, 25]],
      defaultProfile: {
        hp: 1,
        armorSave: 0.5,
        wardSave: 0,
        attackRange: 1,
        attackStrength: 3,
        attackSkill: 3,
        movementSpeed: 4,
      },
    },
    cavalry: {
      name: 'Cavalry',
      baseSize: 50,
      formationSlots: [[0, 0], [50, 0], [0, 50], [50, 50]],
      defaultProfile: {
        hp: 2,
        armorSave: 0.66,
        wardSave: 0,
        attackRange: 1,
        attackStrength: 4,
        attackSkill: 3,
        movementSpeed: 8,
      },
    },
    monster: {
      name: 'Monster',
      baseSize: 100,
      formationSlots: [[0, 0]],
      defaultProfile: {
        hp: 10,
        armorSave: 0.33,
        wardSave: 0,
        attackRange: 2,
        attackStrength: 6,
        attackSkill: 4,
        movementSpeed: 6,
      },
    },
    warMachine: {
      name: 'War Machine',
      baseSize: 75,
      formationSlots: [[0, 0]],
      defaultProfile: {
        hp: 5,
        armorSave: 0.5,
        wardSave: 0,
        attackRange: 24,
        attackStrength: 5,
        attackSkill: 3,
        movementSpeed: 0,
      },
    },
  },
  orderTypes: ['move', 'attack', 'hold', 'formation', 'retreat', 'supply'],
  subPhases: ['move', 'shoot', 'melee', 'morale', 'supply'],
  logistics: {
    documentTypes: ['depot', 'supplyLine'],
    schemas: {
      depot: {
        type: 'object',
        properties: {
          capacity: { type: 'number' },
          supplies: { type: 'number' },
        },
      },
      supplyLine: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
          efficiency: { type: 'number' },
        },
      },
    },
  },
};

// ============================================================================
// PRNG Helper (xoshiro128**)
// ============================================================================

class SimplePRNG {
  private s: [number, number, number, number];

  constructor(seed: number) {
    // Initialize state from seed
    let s = seed >>> 0;
    this.s = [
      ((s ^= s << 13), (s ^= s >>> 17), (s ^= s << 5)) >>> 0,
      ((s ^= s << 13), (s ^= s >>> 17), (s ^= s << 5)) >>> 0,
      ((s ^= s << 13), (s ^= s >>> 17), (s ^= s << 5)) >>> 0,
      ((s ^= s << 13), (s ^= s >>> 17), (s ^= s << 5)) >>> 0,
    ];
  }

  next(): number {
    const [s0, s1, s2, s3] = this.s;
    const result = (Math.imul(s1, 0x9e3779bb) ^ s0) >>> 0;
    s3 ^= s0;
    s2 ^= s1;
    s1 ^= s2;
    s0 ^= s3;
    this.s[1] = s1;
    this.s[2] = s2;
    this.s[3] = s3;
    this.s[0] = s0;
    return result / 0xffffffff;
  }

  // Roll dice: ndX + mod
  roll(n: number, x: number, mod: number = 0): number {
    let sum = mod;
    for (let i = 0; i < n; i++) {
      sum += Math.floor(this.next() * x) + 1;
    }
    return sum;
  }

  // Roll with success threshold (>= target)
  rollSuccess(n: number, target: number): number {
    let successes = 0;
    for (let i = 0; i < n; i++) {
      if (this.roll(1, 6) >= target) successes++;
    }
    return successes;
  }
}

// ============================================================================
// Order Validation
// ============================================================================

function validateOrder(ctx: RulesContext, unit: UnitView, order: Order): { ok: boolean; error?: string } {
  switch (order.kind) {
    case 'move': {
      if (!order.path || order.path.length === 0) {
        return { ok: false, error: 'Move order requires a path' };
      }
      const maxMove = unit.profile.movementSpeed || 4;
      // Calculate path length
      let totalDist = 0;
      for (let i = 1; i < order.path.length; i++) {
        const dx = order.path[i].x - order.path[i - 1].x;
        const dy = order.path[i].y - order.path[i - 1].y;
        totalDist += Math.sqrt(dx * dx + dy * dy);
      }
      if (totalDist > maxMove * 2) {
        // Allow double move for run/charge
        if (order.pace !== 'run' && order.pace !== 'charge') {
          return { ok: false, error: `Path too long for march pace (max ${maxMove})` };
        }
      }
      return { ok: true };
    }

    case 'attack': {
      if (!order.targetUnitId) {
        return { ok: false, error: 'Attack order requires a target' };
      }
      const target = ctx.units.find((u) => u.id === order.targetUnitId);
      if (!target) {
        return { ok: false, error: 'Target unit not found' };
      }
      // Check if target is enemy
      if (target.factionId === unit.factionId) {
        return { ok: false, error: 'Cannot attack own faction' };
      }
      return { ok: true };
    }

    case 'hold':
    case 'formation':
    case 'retreat':
    case 'supply':
      return { ok: true };

    case 'custom':
      // Custom orders validated by system-specific logic
      return { ok: true };

    default:
      return { ok: false, error: `Unknown order type: ${(order as any).kind}` };
  }
}

// ============================================================================
// Turn Resolution
// ============================================================================

function resolveTurn(
  ctx: RulesContext,
  pool: ModelPool,
  units: UnitView[],
  orders: Map<number, Order>,
  rng: SimplePRNG,
  emit: (event: SimEvent) => void
): void {
  const { subPhases } = schema;

  // Execute each sub-phase
  for (const phase of subPhases) {
    switch (phase) {
      case 'move':
        executeMovePhase(ctx, pool, units, orders, rng, emit);
        break;
      case 'shoot':
        executeShootPhase(ctx, pool, units, orders, rng, emit);
        break;
      case 'melee':
        executeMeleePhase(ctx, pool, units, orders, rng, emit);
        break;
      case 'morale':
        executeMoralePhase(ctx, pool, units, orders, rng, emit);
        break;
      case 'supply':
        executeSupplyPhase(ctx, pool, units, orders, rng, emit);
        break;
    }
  }
}

function executeMovePhase(
  ctx: RulesContext,
  pool: ModelPool,
  units: UnitView[],
  orders: Map<number, Order>,
  rng: SimplePRNG,
  emit: (event: SimEvent) => void
): void {
  for (const unit of units) {
    const order = orders.get(unit.id);
    if (!order || order.kind !== 'move') continue;

    const maxMove = unit.profile.movementSpeed || 4;
    let actualMove = maxMove;

    if (order.pace === 'run') actualMove = maxMove * 2;
    if (order.pace === 'charge') actualMove = maxMove * 2;

    // Move models along path
    const path = order.path;
    if (!path || path.length === 0) continue;

    // Simple movement: move all models toward first waypoint
    const target = path[0];
    for (let i = 0; i < pool.count; i++) {
      if (pool.unitIdx[i] !== unit.internalIdx) continue;
      if (pool.status[i] & 0x1) continue; // Skip dead models

      const dx = target.x - pool.x[i];
      const dy = target.y - pool.y[i];
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > 0) {
        const moveAmt = Math.min(actualMove, dist);
        pool.x[i] += (dx / dist) * moveAmt;
        pool.y[i] += (dy / dist) * moveAmt;

        // Update facing
        pool.rot[i] = Math.atan2(dy, dx);
      }
    }

    emit({
      kind: 'movement',
      unitId: unit.id,
      distance: actualMove,
      pace: order.pace,
    });
  }
}

function executeShootPhase(
  ctx: RulesContext,
  pool: ModelPool,
  units: UnitView[],
  orders: Map<number, Order>,
  rng: SimplePRNG,
  emit: (event: SimEvent) => void
): void {
  for (const unit of units) {
    const order = orders.get(unit.id);
    if (!order || order.kind !== 'attack') continue;

    const targetUnit = ctx.units.find((u) => u.id === (order as any).targetUnitId);
    if (!targetUnit) continue;

    // Check range
    const range = unit.profile.attackRange || 1;
    // Simplified: check if units are in range
    const dx = unit.position.x - targetUnit.position.x;
    const dy = unit.position.y - targetUnit.position.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist <= range * 10) {
      // Shooting attack
      const numModels = Math.min(10, unit.stats.strength); // Simplified
      const hits = rng.rollSuccess(numModels, 4); // Hit on 4+
      const wounds = rng.rollSuccess(hits, 4); // Wound on 4+

      // Apply damage to target
      applyDamageToUnit(pool, targetUnit, wounds, rng, emit);

      emit({
        kind: 'shooting',
        unitId: unit.id,
        targetUnitId: targetUnit.id,
        hits,
        wounds,
      });
    }
  }
}

function executeMeleePhase(
  ctx: RulesContext,
  pool: ModelPool,
  units: UnitView[],
  orders: Map<number, Order>,
  rng: SimplePRNG,
  emit: (event: SimEvent) => void
): void {
  // Find engaged units (simplified: within 2 grid units)
  const engagedPairs: Array<[UnitView, UnitView]> = [];

  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const u1 = units[i];
      const u2 = units[j];

      if (u1.factionId === u2.factionId) continue;

      const dx = u1.position.x - u2.position.x;
      const dy = u1.position.y - u2.position.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 2) {
        engagedPairs.push([u1, u2]);
      }
    }
  }

  // Resolve combat
  for (const [u1, u2] of engagedPairs) {
    // Each model attacks
    const attacks1 = Math.floor(u1.stats.strength * 1.5);
    const attacks2 = Math.floor(u2.stats.strength * 1.5);

    const hits1 = rng.rollSuccess(attacks1, 4);
    const hits2 = rng.rollSuccess(attacks2, 4);

    const wounds1 = rng.rollSuccess(hits1, 4);
    const wounds2 = rng.rollSuccess(hits2, 4);

    // Apply damage
    applyDamageToUnit(pool, u2, wounds1, rng, emit);
    applyDamageToUnit(pool, u1, wounds2, rng, emit);

    emit({
      kind: 'melee',
      unitId: u1.id,
      targetUnitId: u2.id,
      attacks: [attacks1, attacks2],
      hits: [hits1, hits2],
      wounds: [wounds1, wounds2],
    });
  }
}

function executeMoralePhase(
  ctx: RulesContext,
  pool: ModelPool,
  units: UnitView[],
  orders: Map<number, Order>,
  rng: SimplePRNG,
  emit: (event: SimEvent) => void
): void {
  for (const unit of units) {
    const casualties = unit.stats.strength < (unit.profile as any).startingStrength ? 1 : 0;
    if (casualties > 0) {
      // Morale check
      const moraleRoll = rng.roll(2, 6);
      const moraleTarget = 7 + (unit.stats.morale || 0) - casualties;

      if (moraleRoll > moraleTarget) {
        // Failed morale - rout
        unit.stats.routed = true;
        emit({
          kind: 'morale',
          unitId: unit.id,
          roll: moraleRoll,
          target: moraleTarget,
          failed: true,
          result: 'routed',
        });
      } else {
        emit({
          kind: 'morale',
          unitId: unit.id,
          roll: moraleRoll,
          target: moraleTarget,
          failed: false,
          result: 'steady',
        });
      }
    }
  }
}

function executeSupplyPhase(
  ctx: RulesContext,
  pool: ModelPool,
  units: UnitView[],
  orders: Map<number, Order>,
  rng: SimplePRNG,
  emit: (event: SimEvent) => void
): void {
  // Simple attrition based on supply status
  for (const unit of units) {
    if (unit.stats.supply <= 0) {
      // Attrition
      const attrition = rng.roll(1, 6);
      if (attrition >= 5) {
        // Take a wound
        applyDamageToUnit(pool, unit, 1, rng, emit);
        emit({
          kind: 'attrition',
          unitId: unit.id,
          damage: 1,
          reason: 'no_supply',
        });
      }
    }
  }
}

function applyDamageToUnit(
  pool: ModelPool,
  unit: UnitView,
  damage: number,
  rng: SimplePRNG,
  emit: (event: SimEvent) => void
): void {
  // Distribute damage among models
  let remainingDamage = damage;

  for (let i = 0; i < pool.count && remainingDamage > 0; i++) {
    if (pool.unitIdx[i] !== unit.internalIdx) continue;
    if (pool.status[i] & 0x1) continue; // Skip dead

    // Try armor save
    const armorSave = pool.sys['armorSave']?.[i] || 0;
    if (rng.next() < armorSave) {
      emit({
        kind: 'save',
        unitId: unit.id,
        modelIndex: i,
        saveType: 'armor',
        success: true,
      });
      continue;
    }

    // Apply damage
    pool.hp[i] -= 1;
    if (pool.hp[i] <= 0) {
      pool.status[i] |= 0x1; // Mark as dead
      remainingDamage--;
      emit({
        kind: 'casualty',
        unitId: unit.id,
        modelIndex: i,
      });
    }
  }
}

// ============================================================================
// Detection Radius
// ============================================================================

function detection(ctx: RulesContext, unit: UnitView): number {
  // Base detection radius by unit type
  const baseRadius = unit.profile.movementSpeed && unit.profile.movementSpeed > 6 ? 8 : 5;
  return baseRadius;
}

// ============================================================================
// Forecast (client-side, pure)
// ============================================================================

function forecast(ctx: RulesContext, army: any): Forecast {
  // Simple attrition forecast based on current supply
  const unitsInNeed = army.units.filter((u: UnitView) => u.stats.supply <= 0);
  const expectedAttrition = Math.ceil(unitsInNeed.length * 0.17); // ~1/6 chance

  return {
    expectedCasualties: expectedAttrition,
    supplyStatus: army.supply > 0 ? 'adequate' : 'critical',
    moraleRisk: army.units.some((u: UnitView) => u.stats.morale < 5) ? 'high' : 'normal',
  };
}

// ============================================================================
// Export
// ============================================================================

export const massBattleBasic: RulesModule = {
  schema,
  validateOrder,
  resolveTurn,
  detection,
  forecast,
};
