export type DieSize = 4 | 6 | 8 | 10 | 12 | 20 | 100;

export type Side = "ally" | "foe";

export interface Combatant {
  id: string;
  name: string;
  side: Side;
  hp: number;
  maxHp: number;
  ac: number;
  init: number;
  conditions: string[];
  fallen: boolean;
}

export type LogKind =
  | "system"
  | "round"
  | "join"
  | "hit"
  | "miss"
  | "crit"
  | "fumble"
  | "damage"
  | "heal"
  | "death";

export interface LogEntry {
  id: string;
  kind: LogKind;
  text: string;
  round: number;
  stamp: number;
}

export interface PoolResult {
  rolls: number[];
  total: number;
  formula: string;
}

export interface AttackSpec {
  attackerId: string;
  targetId: string;
  atkMod: number;
  dmgCount: number;
  dmgSides: DieSize;
  dmgMod: number;
}

export interface AttackOutcome {
  attackRoll: number;
  attackMod: number;
  attackTotal: number;
  targetAC: number;
  attackerName: string;
  targetName: string;
  outcome: "crit" | "hit" | "miss" | "fumble";
  damage?: PoolResult;
  applied?: number;
  killed?: boolean;
}
