import { describe, it, expect } from 'vitest';
import * as dice from '../dice';

describe('DiceParser', () => {
  const parser = new dice.DiceParser();

  it('parses simple die formula', () => {
    const terms = parser.parse('1d20');
    expect(terms).toHaveLength(1);
    const term = terms[0]!;
    expect(term.number).toBe(1);
    expect(term.faces).toBe(20);
    expect(term.modifiers).toHaveLength(0);
  });

  it('parses multiple dice', () => {
    const terms = parser.parse('3d6');
    expect(terms).toHaveLength(1);
    const term = terms[0]!;
    expect(term.number).toBe(3);
    expect(term.faces).toBe(6);
  });

  it('parses dice pool with addition', () => {
    const terms = parser.parse('1d20 + 1d8 + 5');
    expect(terms).toHaveLength(3);
    expect(terms[0]!.number).toBe(1);
    expect(terms[0]!.faces).toBe(20);
    expect(terms[1]!.number).toBe(1);
    expect(terms[1]!.faces).toBe(8);
    expect(terms[2]!.number).toBe(5);
    expect(terms[2]!.faces).toBe(1);
  });

  it('parses keep highest modifier', () => {
    const terms = parser.parse('4d6kh1');
    const term = terms[0]!;
    expect(term.modifiers).toHaveLength(1);
    expect(term.modifiers[0]!.type).toBe('keep');
    expect(term.modifiers[0]!.count).toBe(1);
  });

  it('parses drop lowest modifier', () => {
    const terms = parser.parse('4d6dl1');
    const term = terms[0]!;
    expect(term.modifiers).toHaveLength(1);
    expect(term.modifiers[0]!.type).toBe('drop');
  });

  it('parses explode modifier', () => {
    const terms = parser.parse('1d6x');
    const term = terms[0]!;
    expect(term.modifiers.some(m => m.type === 'explode')).toBe(true);
  });

  it('parses reroll modifier', () => {
    const terms = parser.parse('1d6r');
    const term = terms[0]!;
    expect(term.modifiers.some(m => m.type === 'reroll')).toBe(true);
  });

  it('caches parsed formulas', () => {
    const first = parser.parse('2d10');
    const second = parser.parse('2d10');
    expect(first).toBe(second);
  });
});

describe('PRNG', () => {
  it('produces deterministic sequence from seed', () => {
    const rng1 = new dice.PRNG(12345);
    const rng2 = new dice.PRNG(12345);
    
    const seq1 = [rng1.next(), rng1.next(), rng1.next()];
    const seq2 = [rng2.next(), rng2.next(), rng2.next()];
    
    expect(seq1).toEqual(seq2);
  });

  it('produces different sequences from different seeds', () => {
    const rng1 = new dice.PRNG(12345);
    const rng2 = new dice.PRNG(54321);
    
    expect(rng1.next()).not.toBe(rng2.next());
  });

  it('generates integers in range', () => {
    const rng = new dice.PRNG(Date.now());
    for (let i = 0; i < 100; i++) {
      const val = rng.nextInt(1, 6);
      expect(val).toBeGreaterThanOrEqual(1);
      expect(val).toBeLessThanOrEqual(6);
    }
  });

  it('clones correctly', () => {
    const rng1 = new dice.PRNG(99999);
    const rng2 = rng1.clone();
    
    expect(rng1.next()).toBe(rng2.next());
    expect(rng1.next()).toBe(rng2.next());
  });
});

describe('DiceRoller', () => {
  it('rolls dice and returns total', () => {
    const rng = new dice.PRNG(12345);
    const roller = new dice.DiceRoller(rng);
    const terms = new dice.DiceParser().parse('2d6');
    const result = roller.roll(terms);
    
    expect(result.total).toBeGreaterThanOrEqual(2);
    expect(result.total).toBeLessThanOrEqual(12);
    expect(result.rolls).toHaveLength(1);
    expect(result.rolls[0]).toHaveLength(2);
  });

  it('handles keep highest modifier', () => {
    const rng = new dice.PRNG(54321);
    const roller = new dice.DiceRoller(rng);
    const terms = new dice.DiceParser().parse('4d6kh3');
    const result = roller.roll(terms);
    
    expect(result.rolls[0]).toHaveLength(3); // Only 3 kept
  });

  it('handles success counting', () => {
    const rng = new dice.PRNG(11111);
    const roller = new dice.DiceRoller(rng);
    const terms = new dice.DiceParser().parse('5d6cs>=4');
    const result = roller.roll(terms);
    
    expect(result.successCount).toBeDefined();
    expect(result.successCount! >= 0).toBe(true);
  });
});

describe('DiceService', () => {
  const service = new dice.DiceService();

  it('resolves roll requests', async () => {
    const response = await service.resolveRoll({
      formula: '1d20 + 5',
      userId: 'test-user'
    });
    
    expect(response.requestId).toBeDefined();
    expect(response.result.total).toBeDefined();
    expect(response.timestamp).toBeDefined();
  });

  it('supports commit-reveal mode', async () => {
    const response = await service.resolveRoll({
      formula: '1d20',
      userId: 'test-user',
      commitReveal: true,
      clientSeed: 'client-seed-123'
    });
    
    expect(response.seeds).toBeDefined();
    expect(response.seeds?.client).toBe('client-seed-123');
    expect(response.seeds?.host).toBeDefined();
  });

  it('substitutes @path references', async () => {
    const response = await service.resolveRoll({
      formula: '1d20 + @modifier',
      userId: 'test-user',
      rollData: { modifier: 5 }
    });
    
    // The formula is rebuilt by the roller, so we check the total includes the modifier
    expect(response.result.total).toBeGreaterThanOrEqual(6); // 1 + 5 minimum
  });

  it('parses inline rolls from chat', () => {
    const text = 'I attack with [[1d20+5]] damage!';
    const { text: processed, rolls } = service.parseInlineRolls(text);
    
    expect(rolls).toHaveLength(1);
    const roll = rolls[0]!;
    expect(roll.formula).toBe('1d20+5');
    expect(processed).toContain('[[1d20+5]]');
  });
});

describe('Determinism', () => {
  it('produces identical results with same seed', () => {
    const seed = 'test-seed-123';
    const formula = '10d6kh8';
    
    const rng1 = new dice.PRNG(seed);
    const roller1 = new dice.DiceRoller(rng1);
    const terms1 = new dice.DiceParser().parse(formula);
    const result1 = roller1.roll(terms1);
    
    const rng2 = new dice.PRNG(seed);
    const roller2 = new dice.DiceRoller(rng2);
    const terms2 = new dice.DiceParser().parse(formula);
    const result2 = roller2.roll(terms2);
    
    expect(result1.total).toBe(result2.total);
    expect(result1.rolls).toEqual(result2.rolls);
  });
});
