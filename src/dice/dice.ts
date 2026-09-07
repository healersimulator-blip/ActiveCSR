/**
 * Dice System - Foundry-compatible formula grammar
 * §11: Dice resolution with commit-reveal mode
 */

import type { UserId } from '../core/types';

export interface DiceTerm {
  number: number;      // number of dice (default 1)
  faces: number;       // faces per die (e.g., 20 for d20)
  modifiers: DieModifier[];
}

export interface DieModifier {
  type: 'keep' | 'drop' | 'explode' | 'reroll' | 'min' | 'max' | 'success' | 'failure';
  value?: number | undefined;
  count?: number | undefined;      // how many to keep/drop (kh1, kl2)
  threshold?: number | undefined;  // for success/failure counting
  target?: number | undefined;     // for explode/reroll thresholds
}

export interface DiceResult {
  total: number;
  rolls: number[][];   // per-die results
  details: string;     // human-readable breakdown
  formula: string;
  successCount?: number;
  failureCount?: number;
}

export interface RollRequest {
  formula: string;
  rollData?: Record<string, number | string>;
  userId: UserId;
  whisperTo?: UserId[];
  commitReveal?: boolean;
  clientSeed?: string;  // for commit-reveal
}

export interface RollResponse {
  requestId: string;
  result: DiceResult;
  seeds?: { client: string; host: string };  // for commit-reveal
  timestamp: number;
}
export class DiceParser {
  private cache = new Map<string, DiceTerm[]>();

  parse(formula: string): DiceTerm[] {
    const cached = this.cache.get(formula);
    if (cached) return cached;

    const terms: DiceTerm[] = [];
    // Remove whitespace and split by + or -
    const normalized = formula.replace(/\s+/g, '');
    
    // Handle dice pools separated by + or -
    const poolParts = normalized.split(/([+-])/);
    let sign = 1;
    
    for (let i = 0; i < poolParts.length; i++) {
      const part = poolParts[i];
      if (!part) continue;  // skip empty strings
      if (part === '+') {
        sign = 1;
        continue;
      }
      if (part === '-') {
        sign = -1;
        continue;
      }
      
      const term = this.parseDieTerm(part, sign);
      if (term) {
        terms.push(term);
      }
    }

    this.cache.set(formula, terms);
    return terms;
  }

  private parseDieTerm(part: string, sign: number): DiceTerm | null {
    // Handle constant numbers
    if (!part.includes('d') && !part.includes('D')) {
      const num = parseFloat(part);
      if (!isNaN(num)) {
        return {
          number: sign * num,
          faces: 1,
          modifiers: []
        };
      }
      return null;
    }

    // Parse NdF format
    const match = part.match(/^(\d*)[dD](\d+)(.*)$/);
    if (!match) return null;

    const [, numStr, facesStr, modStr] = match;
    const number = numStr ? parseInt(numStr, 10) : 1;
    const faces = parseInt(facesStr || '6', 10);
    
    const modifiers = this.parseModifiers(modStr || '');

    return { number: sign * number, faces, modifiers };
  }

  private parseModifiers(modStr: string): DieModifier[] {
    const modifiers: DieModifier[] = [];
    if (!modStr) return modifiers;

    // Match modifier patterns: kh1, kl2, dh1, dl2, x, xo5, r, ro3, cs>10, cf<5, etc.
    const patterns = [
      /kh(\d+)?/gi,      // keep highest
      /kl(\d+)?/gi,      // keep lowest
      /dh(\d+)?/gi,      // drop highest
      /dl(\d+)?/gi,      // drop lowest
      /x(?!(o))?(\d+)?/gi, // explode (optionally with threshold)
      /xo(\d+)?/gi,      // explode with threshold
      /r(?!(o))?(\d+)?/gi, // reroll (optionally with threshold)
      /ro(\d+)?/gi,      // reroll with threshold
      /cs(>|>=|<|<=|=)?(\d+)/gi,  // count success
      /cf(>|>=|<|<=|=)?(\d+)/gi,  // count failure
      /min(\d+)/gi,      // minimum value
      /max(\d+)/gi,      // maximum value
    ];

    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(modStr)) !== null) {
        const full = match[0].toLowerCase();
        
        if (full.startsWith('kh')) {
          modifiers.push({ type: 'keep', value: 1, count: match[1] ? parseInt(match[1]) : 1 });
        } else if (full.startsWith('kl')) {
          modifiers.push({ type: 'drop', value: 0, count: match[1] ? parseInt(match[1]) : 1 });
        } else if (full.startsWith('dh')) {
          modifiers.push({ type: 'drop', value: 1, count: match[1] ? parseInt(match[1]) : 1 });
        } else if (full.startsWith('dl')) {
          modifiers.push({ type: 'drop', value: 0, count: match[1] ? parseInt(match[1]) : 1 });
        } else if (full.startsWith('xo') || full.startsWith('x')) {
          modifiers.push({ 
            type: 'explode', 
            target: match[1] ? parseInt(match[1]) : undefined 
          });
        } else if (full.startsWith('ro') || full.startsWith('r')) {
          modifiers.push({ 
            type: 'reroll', 
            target: match[1] ? parseInt(match[1]) : undefined 
          });
        } else if (full.startsWith('cs')) {
          const op = match[1] ?? '>=';
          const threshold = parseInt(match[2] ?? '0', 10);
          modifiers.push({ type: 'success', threshold, value: this.opToNum(op) });
        } else if (full.startsWith('cf')) {
          const op = match[1] ?? '<';
          const threshold = parseInt(match[2] ?? '0', 10);
          modifiers.push({ type: 'failure', threshold, value: this.opToNum(op) });
        } else if (full.startsWith('min')) {
          modifiers.push({ type: 'min', value: parseInt(match[1] ?? '1', 10) });
        } else if (full.startsWith('max')) {
          modifiers.push({ type: 'max', value: parseInt(match[1] ?? '999', 10) });
        }
      }
    }

    return modifiers;
  }

  private opToNum(op: string): number {
    switch (op) {
      case '>': return 1;
      case '>=': return 2;
      case '<': return 3;
      case '<=': return 4;
      case '=': return 5;
      default: return 2;
    }
  }
}

/**
 * Seeded PRNG for deterministic rolls (xoshiro128**)
 */
export class PRNG {
  private state: Uint32Array;

  constructor(seed: number | string) {
    const numSeed = typeof seed === 'string' ? this.hashString(seed) : seed;
    this.state = new Uint32Array([numSeed, numSeed ^ 0x12345678, numSeed ^ 0x9abcdef0, numSeed ^ 0xfedcba98]);
  }

  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash >>> 0;
  }

  private rotl(x: number, k: number): number {
    return ((x << k) | (x >>> (32 - k))) >>> 0;
  }

  next(): number {
    const s1 = this.state[1] ?? 0;
    const result = this.rotl(s1 * 5, 7) * 9 >>> 0;
    const t = s1 << 9;

    const s0 = this.state[0] ?? 0;
    const s2 = this.state[2] ?? 0;
    const s3 = this.state[3] ?? 0;

    this.state[2] = s2 ^ s0;
    this.state[3] = s3 ^ s1;
    this.state[0] = s0 ^ this.state[2];
    this.state[1] = s1 ^ this.state[3];

    this.state[0] = this.state[0] ^ t;
    this.state[3] = this.rotl(this.state[3], 11);

    return result;
  }

  nextInt(min: number, max: number): number {
    const range = max - min + 1;
    return min + (this.next() % range);
  }

  clone(): PRNG {
    const copy = new PRNG(0);
    copy.state = new Uint32Array(this.state);
    return copy;
  }
}

/**
 * Dice roller - evaluates parsed terms with modifiers
 */
export class DiceRoller {
  private rng: PRNG;

  constructor(rng?: PRNG) {
    this.rng = rng ?? new PRNG(Date.now());
  }

  roll(terms: DiceTerm[]): DiceResult {
    const allRolls: number[][] = [];
    let total = 0;
    const details: string[] = [];

    for (const term of terms) {
      const rolls = this.rollTerm(term);
      allRolls.push(rolls.values);
      total += rolls.sum;
      details.push(`${rolls.count}d${term.faces}: [${rolls.values.join(', ')}] = ${rolls.sum}`);
    }

    return {
      total,
      rolls: allRolls,
      details: details.join(' + '),
      formula: this.buildFormula(terms),
      ...this.countSuccesses(terms, allRolls)
    };
  }

  private rollTerm(term: DiceTerm): { values: number[]; sum: number; count: number } {
    const absNumber = Math.abs(term.number);
    const values: number[] = [];

    // Roll initial dice
    for (let i = 0; i < absNumber; i++) {
      let roll = this.rng.nextInt(1, term.faces);
      
      // Apply min/max modifiers first
      for (const mod of term.modifiers) {
        if (mod.type === 'min' && roll < (mod.value ?? 1)) {
          roll = mod.value!;
        }
        if (mod.type === 'max' && roll > (mod.value ?? term.faces)) {
          roll = mod.value!;
        }
      }

      // Handle explode
      const explodeMods = term.modifiers.filter(m => m.type === 'explode');
      for (const expMod of explodeMods) {
        const threshold = expMod.target ?? term.faces;
        while (roll >= threshold) {
          values.push(roll);
          roll = this.rng.nextInt(1, term.faces);
          // Safety limit to prevent infinite loops
          if (values.length > absNumber * 10) break;
        }
      }

      // Handle reroll
      const rerollMods = term.modifiers.filter(m => m.type === 'reroll');
      for (const rerollMod of rerollMods) {
        const threshold = rerollMod.target ?? 1;
        let rerollCount = 0;
        while (roll <= threshold && rerollCount < 10) {
          roll = this.rng.nextInt(1, term.faces);
          rerollCount++;
        }
      }

      values.push(roll);
    }

    // Apply keep/drop modifiers
    let finalValues = values;
    for (const mod of term.modifiers) {
      if (mod.type === 'keep' || mod.type === 'drop') {
        const sorted = [...finalValues].sort((a, b) => mod.type === 'keep' ? b - a : a - b);
        const count = mod.count ?? 1;
        finalValues = mod.type === 'keep' 
          ? sorted.slice(0, count)
          : sorted.slice(count);
      }
    }

    const sum = finalValues.reduce((a, b) => a + b, 0);
    return { values: finalValues, sum: term.number < 0 ? -sum : sum, count: absNumber };
  }

  private countSuccesses(terms: DiceTerm[], rolls: number[][]): { successCount?: number; failureCount?: number } {
    let successCount = 0;
    let failureCount = 0;

    for (let i = 0; i < terms.length; i++) {
      const term = terms[i];
      if (!term) continue;
      const termRolls = rolls[i] ?? [];
      
      for (const mod of term.modifiers) {
        if (mod.type === 'success' && mod.threshold !== undefined) {
          for (const roll of termRolls) {
            if (this.checkSuccess(roll, mod.threshold, mod.value ?? 2)) {
              successCount++;
            }
          }
        }
        if (mod.type === 'failure' && mod.threshold !== undefined) {
          for (const roll of termRolls) {
            if (this.checkFailure(roll, mod.threshold, mod.value ?? 3)) {
              failureCount++;
            }
          }
        }
      }
    }

    return successCount > 0 || failureCount > 0 ? { successCount, failureCount } : {};
  }

  private checkSuccess(roll: number, threshold: number, op: number): boolean {
    switch (op) {
      case 1: return roll > threshold;
      case 2: return roll >= threshold;
      case 3: return roll < threshold;
      case 4: return roll <= threshold;
      case 5: return roll === threshold;
      default: return roll >= threshold;
    }
  }

  private checkFailure(roll: number, threshold: number, op: number): boolean {
    switch (op) {
      case 1: return roll > threshold;
      case 2: return roll >= threshold;
      case 3: return roll < threshold;
      case 4: return roll <= threshold;
      case 5: return roll === threshold;
      default: return roll < threshold;
    }
  }

  private buildFormula(terms: DiceTerm[]): string {
    return terms.map(t => {
      const sign = t.number < 0 ? '-' : '';
      const num = Math.abs(t.number);
      let formula = `${num !== 1 ? num : ''}d${t.faces}`;
      
      for (const mod of t.modifiers) {
        switch (mod.type) {
          case 'keep': formula += `kh${mod.count ?? 1}`; break;
          case 'drop': formula += `dl${mod.count ?? 1}`; break;
          case 'explode': formula += mod.target ? `xo${mod.target}` : 'x'; break;
          case 'reroll': formula += mod.target ? `ro${mod.target}` : 'r'; break;
          case 'success': formula += `cs>=${mod.threshold}`; break;
          case 'failure': formula += `cf<${mod.threshold}`; break;
          case 'min': formula += `min${mod.value}`; break;
          case 'max': formula += `max${mod.value}`; break;
        }
      }
      
      return sign + formula;
    }).join(' + ');
  }
}

/**
 * Host-side dice resolution service
 */
export class DiceService {
  private parser = new DiceParser();

  /**
   * Resolve a roll request on the host
   */
  async resolveRoll(request: RollRequest, seed?: string): Promise<RollResponse> {
    const requestId = crypto.randomUUID();
    
    // Create seeded RNG if seed provided (for commit-reveal or turn-based)
    const rng = seed ? new PRNG(seed) : new PRNG(Date.now());
    const roller = new DiceRoller(rng);

    // Substitute @path references in formula
    let formula = request.formula;
    if (request.rollData) {
      formula = this.substitutePaths(formula, request.rollData);
    }

    const terms = this.parser.parse(formula);
    const result = roller.roll(terms);

    const response: RollResponse = {
      requestId,
      result,
      timestamp: Date.now()
    };

    // Add seeds for commit-reveal mode
    if (request.commitReveal && request.clientSeed) {
      const hostSeed = crypto.randomUUID();
      response.seeds = {
        client: request.clientSeed,
        host: hostSeed
      };
      // Re-roll with combined seed for deterministic result
      const combinedSeed = request.clientSeed + hostSeed;
      const deterministicRng = new PRNG(combinedSeed);
      const deterministicRoller = new DiceRoller(deterministicRng);
      response.result = deterministicRoller.roll(terms);
    }

    return response;
  }

  private substitutePaths(formula: string, data: Record<string, number | string>): string {
    return formula.replace(/@([\w.]+)/g, (_, path) => {
      const parts = path.split('.');
      let value: unknown = data;
      for (const part of parts) {
        if (typeof value === 'object' && value !== null && part in value) {
          value = (value as Record<string, unknown>)[part];
        } else {
          value = undefined;
          break;
        }
      }
      return value !== undefined ? String(value) : '0';
    });
  }

  /**
   * Parse inline roll notation from chat messages: [[1d20+5]]
   */
  parseInlineRolls(text: string): { text: string; rolls: RollRequest[] } {
    const rolls: RollRequest[] = [];
    const processedText = text.replace(/\[\[(.*?)\]\]/g, (_, formula) => {
      rolls.push({
        formula: formula.trim(),
        userId: 'system',
        commitReveal: false
      });
      return `[[${formula.trim()}]]`; // Keep notation for rendering
    });

    return { text: processedText, rolls };
  }
}

// Export singleton for convenience
export const diceService = new DiceService();
