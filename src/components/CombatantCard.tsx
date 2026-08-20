import { useState } from "react";
import type { Combatant } from "../types";
import { CONDITIONS } from "../lib/dice";
import { DieIcon, PlusIcon, ShieldIcon, TrashIcon } from "./icons";

interface Props {
  c: Combatant;
  active: boolean;
  onDamage: (id: string, amount: number) => void;
  onHeal: (id: string, amount: number) => void;
  onToggleCondition: (id: string, cond: string) => void;
  onRemove: (id: string) => void;
  onRerollInit: (id: string) => void;
}

export function CombatantCard({ c, active, onDamage, onHeal, onToggleCondition, onRemove, onRerollInit }: Props) {
  const [amt, setAmt] = useState("5");
  const [condOpen, setCondOpen] = useState(false);
  const [flash, setFlash] = useState<{ kind: "dmg" | "heal"; key: number } | null>(null);

  const pct = c.maxHp > 0 ? Math.max(0, Math.min(100, Math.round((c.hp / c.maxHp) * 100))) : 0;
  const barColor = pct > 60 ? "bg-moss-500" : pct > 30 ? "bg-gold-500" : "bg-blood-500";

  const apply = (mode: "dmg" | "heal") => {
    const n = Math.max(1, parseInt(amt, 10) || 0);
    if (mode === "dmg") onDamage(c.id, n);
    else onHeal(c.id, n);
    setFlash({ kind: mode, key: Date.now() });
  };

  return (
    <article
      className={`relative panel panel-notch p-4 transition-all duration-300 ${
        active ? "card-active" : "hover:border-ink-500 hover:-translate-y-0.5"
      } ${c.fallen ? "opacity-80" : ""}`}
    >
      <div className={c.fallen ? "grayscale" : ""}>
        {/* header */}
        <div className="flex items-start gap-2">
          <span
            className={`mt-2 w-2 h-2 rotate-45 shrink-0 ${c.side === "ally" ? "bg-steel-400" : "bg-ember-400"}`}
            title={c.side === "ally" ? "Ally" : "Foe"}
          />
          <h3 className="font-display font-bold text-lg text-mist-100 leading-tight flex-1 min-w-0 truncate">
            {c.name}
          </h3>
          <div className="flex items-center gap-1.5 shrink-0">
            {active && (
              <span className="num text-[9px] font-extrabold tracking-[0.18em] text-gold-300 border border-gold-500/50 bg-gold-500/10 px-1.5 py-0.5">
                ACTIVE
              </span>
            )}
            <span
              title={`Initiative ${c.init}`}
              className="num text-[11px] font-bold text-gold-300 border border-gold-500/40 bg-gold-500/10 px-1.5 py-0.5"
            >
              {c.init}
            </span>
            <button
              onClick={() => onRerollInit(c.id)}
              title="Re-roll initiative (d20)"
              className="text-mist-500 hover:text-gold-400 transition-colors"
            >
              <DieIcon sides={20} className="w-4 h-4" />
            </button>
            <button
              onClick={() => onRemove(c.id)}
              title="Remove from the table"
              className="text-mist-500 hover:text-blood-400 transition-colors"
            >
              <TrashIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* hp */}
        <div className="mt-3 flex items-end justify-between gap-3">
          <div className="flex items-baseline gap-1.5">
            <span className="num text-3xl font-extrabold text-mist-100 leading-none">{c.hp}</span>
            <span className="num text-xs text-mist-500">/ {c.maxHp} HP</span>
          </div>
          <span
            className="flex items-center gap-1.5 num text-xs text-mist-300 border border-ink-600 bg-ink-900/60 px-2 py-1"
            title="Armor Class"
          >
            <ShieldIcon className="w-3.5 h-3.5 text-steel-400" /> {c.ac}
          </span>
        </div>
        <div className="mt-2 h-2.5 bg-ink-900 border border-ink-700 overflow-hidden">
          <div
            className={`h-full ${barColor} bar-sheen transition-all duration-500 ease-out`}
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* conditions */}
        <div className="mt-3 relative flex flex-wrap items-center gap-1.5 min-h-[26px]">
          {c.conditions.map(cond => (
            <button
              key={cond}
              onClick={() => onToggleCondition(c.id, cond)}
              title={`Remove ${cond}`}
              className="group flex items-center gap-1 text-[11px] font-semibold tracking-wide text-gold-300 border border-gold-500/45 bg-gold-500/10 px-2 py-0.5 hover:bg-blood-500/15 hover:border-blood-500/50 hover:text-blood-400 transition-colors"
            >
              {cond}
              <span className="opacity-50 group-hover:opacity-100">&times;</span>
            </button>
          ))}
          <button
            onClick={() => setCondOpen(o => !o)}
            className="flex items-center gap-1 text-[11px] font-semibold text-mist-400 border border-dashed border-ink-500 px-2 py-0.5 hover:text-gold-300 hover:border-gold-500/50 transition-colors"
            title="Add a condition"
          >
            <PlusIcon className="w-3 h-3" /> condition
          </button>

          {condOpen && (
            <>
              <button
                className="fixed inset-0 z-20 cursor-default"
                aria-label="Close conditions"
                onClick={() => setCondOpen(false)}
              />
              <div className="absolute z-30 left-0 top-full mt-1.5 panel p-1.5 w-48 grid gap-1 slide-up">
                {CONDITIONS.map(cond => {
                  const on = c.conditions.includes(cond);
                  return (
                    <button
                      key={cond}
                      onClick={() => onToggleCondition(c.id, cond)}
                      className={`flex items-center justify-between text-left text-[12px] px-2 py-1 border transition-colors ${
                        on
                          ? "text-gold-300 border-gold-500/50 bg-gold-500/10"
                          : "text-mist-300 border-transparent hover:border-ink-500 hover:bg-ink-800"
                      }`}
                    >
                      {cond}
                      {on && <span className="w-1.5 h-1.5 rotate-45 bg-gold-400" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* damage / heal */}
        <div className="mt-3.5 flex items-center gap-2">
          <input
            value={amt}
            onChange={e => setAmt(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
            inputMode="numeric"
            aria-label={`${c.name} damage or heal amount`}
            className="num w-14 text-center text-sm font-bold text-mist-100 bg-ink-900 border border-ink-600 focus:border-gold-500/60 outline-none px-1 py-1.5 transition-colors"
          />
          <button
            onClick={() => apply("dmg")}
            disabled={c.fallen}
            className="flex-1 num text-[11px] font-bold tracking-[0.14em] text-blood-400 border border-blood-500/50 bg-blood-500/10 py-1.5 hover:bg-blood-500/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            DAMAGE
          </button>
          <button
            onClick={() => apply("heal")}
            className="flex-1 num text-[11px] font-bold tracking-[0.14em] text-moss-400 border border-moss-500/50 bg-moss-500/10 py-1.5 hover:bg-moss-500/25 transition-colors"
          >
            {c.fallen ? "REVIVE" : "HEAL"}
          </button>
        </div>
      </div>

      {/* fallen ribbon */}
      {c.fallen && (
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 -rotate-6 border-y-2 border-blood-500/70 bg-blood-600/15 text-center py-1 pointer-events-none">
          <span className="font-display font-bold tracking-[0.5em] text-blood-400 text-sm">FALLEN</span>
        </div>
      )}

      {/* hit flash */}
      {flash && <div key={flash.key} className={flash.kind === "dmg" ? "flash-dmg" : "flash-heal"} />}
    </article>
  );
}
