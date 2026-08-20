import type { Combatant, PoolResult } from "../types";

export const uid = (): string =>
  Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const rollDie = (sides: number): number => 1 + Math.floor(Math.random() * sides);

export function rollPool(count: number, sides: number, mod: number): PoolResult {
  const n = Math.max(1, Math.min(20, Math.round(count)));
  const rolls = Array.from({ length: n }, () => rollDie(sides));
  const total = rolls.reduce((a, b) => a + b, 0) + mod;
  const modPart = mod === 0 ? "" : mod > 0 ? `+${mod}` : `${mod}`;
  return { rolls, total, formula: `${n}d${sides}${modPart}` };
}

export const CONDITIONS = [
  "Poisoned",
  "Stunned",
  "Prone",
  "Grappled",
  "Invisible",
  "Concentrating",
  "Frightened",
  "Blessed",
] as const;

export function sampleEncounter(): Combatant[] {
  return [
    { id: uid(), name: "Sera Vane", side: "ally", hp: 34, maxHp: 34, ac: 16, init: 18, conditions: ["Concentrating"], fallen: false },
    { id: uid(), name: "Bramble", side: "ally", hp: 27, maxHp: 27, ac: 14, init: 12, conditions: [], fallen: false },
    { id: uid(), name: "Orc Warchief", side: "foe", hp: 45, maxHp: 45, ac: 15, init: 15, conditions: [], fallen: false },
    { id: uid(), name: "Goblin Archer", side: "foe", hp: 12, maxHp: 12, ac: 13, init: 9, conditions: [], fallen: false },
    { id: uid(), name: "Dire Wolf", side: "foe", hp: 22, maxHp: 22, ac: 14, init: 16, conditions: [], fallen: false },
  ];
}
