import type { Combatant } from "../types";
import { SkullIcon } from "./icons";

interface Props {
  order: Combatant[];
  activeId: string | null;
  started: boolean;
  onJump: (id: string) => void;
}

export function InitiativeTrack({ order, activeId, started, onJump }: Props) {
  return (
    <section className="panel px-4 py-3 reveal" style={{ animationDelay: "60ms" }}>
      <div className="flex items-center gap-4">
        <div className="shrink-0 hidden sm:block">
          <p className="text-[10px] font-bold tracking-[0.28em] text-mist-500">INITIATIVE</p>
          <p className="font-display font-bold text-gold-400 text-sm leading-tight">Order of battle</p>
        </div>
        <div className="h-9 w-px bg-ink-600 hidden sm:block" />
        <div className="flex gap-2 overflow-x-auto flex-1 py-0.5">
          {order.length === 0 ? (
            <p className="text-sm text-mist-500 italic py-1.5">
              The muster roll is empty — add combatants below.
            </p>
          ) : (
            order.map((c, i) => {
              const isActive = started && c.id === activeId && !c.fallen;
              const clickable = started && !c.fallen;
              const hpPct = c.maxHp > 0 ? Math.max(0, Math.min(100, (c.hp / c.maxHp) * 100)) : 0;
              return (
                <button
                  key={c.id}
                  onClick={() => clickable && onJump(c.id)}
                  disabled={!clickable}
                  title={
                    clickable
                      ? `Seize the turn for ${c.name}`
                      : c.fallen
                        ? `${c.name} has fallen`
                        : `${c.name} — initiative ${c.init}`
                  }
                  className={`shrink-0 flex items-center gap-2.5 px-3 py-1.5 border text-left transition-all duration-200 ${
                    isActive
                      ? "border-gold-400 bg-gold-500/10 shadow-[0_0_22px_rgba(237,182,79,0.22)]"
                      : "border-ink-600 bg-ink-900/50"
                  } ${clickable ? "hover:border-mist-500 hover:-translate-y-px cursor-pointer" : "cursor-default"} ${
                    c.fallen ? "opacity-40 grayscale" : ""
                  }`}
                >
                  <span className={`num text-[10px] font-bold w-4 ${isActive ? "text-gold-300" : "text-mist-500"}`}>
                    {i + 1}
                  </span>
                  <span
                    className={`num text-xl font-extrabold leading-none ${isActive ? "text-gold-300" : "text-mist-200"}`}
                  >
                    {c.init}
                  </span>
                  <span className="flex flex-col min-w-0">
                    <span
                      className={`text-xs font-bold leading-tight truncate max-w-[110px] ${
                        isActive ? "text-mist-100" : "text-mist-300"
                      }`}
                    >
                      {c.name}
                    </span>
                    <span className="flex items-center gap-1.5 mt-1">
                      <span className="h-1 w-10 bg-ink-700 overflow-hidden">
                        <span
                          className={`block h-full transition-all duration-500 ${
                            c.side === "ally" ? "bg-steel-500" : "bg-ember-500"
                          }`}
                          style={{ width: `${hpPct}%` }}
                        />
                      </span>
                      {c.fallen ? (
                        <SkullIcon className="w-3 h-3 text-blood-400" />
                      ) : (
                        <span className="num text-[9px] text-mist-500">{c.hp}</span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
