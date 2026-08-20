import { useState } from "react";
import type { LogEntry, LogKind } from "../types";

const COMBAT_KINDS = new Set<LogKind>(["hit", "miss", "crit", "fumble", "damage", "heal", "death"]);

const KIND_DOT: Record<LogKind, string> = {
  system: "bg-mist-500",
  round: "bg-gold-400",
  join: "bg-steel-400",
  hit: "bg-ember-400",
  miss: "bg-mist-600",
  crit: "bg-gold-300",
  fumble: "bg-blood-400",
  damage: "bg-blood-500",
  heal: "bg-moss-400",
  death: "bg-blood-400",
};

const KIND_TEXT: Record<LogKind, string> = {
  system: "text-mist-400",
  round: "text-gold-300",
  join: "text-steel-400",
  hit: "text-ember-300",
  miss: "text-mist-500",
  crit: "text-gold-300",
  fumble: "text-blood-400",
  damage: "text-mist-300",
  heal: "text-moss-400",
  death: "text-blood-400",
};

type Filter = "all" | "combat" | "chronicle";

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "ALL" },
  { key: "combat", label: "BLOWS" },
  { key: "chronicle", label: "CHRONICLE" },
];

export function BattleLog({ log, onClear }: { log: LogEntry[]; onClear: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = log.filter(e =>
    filter === "all" ? true : filter === "combat" ? COMBAT_KINDS.has(e.kind) : !COMBAT_KINDS.has(e.kind)
  );

  return (
    <section className="panel reveal" style={{ animationDelay: "200ms" }}>
      <header className="flex items-center gap-1.5 px-4 pt-3.5 pb-2.5 border-b border-ink-700 flex-wrap">
        <h2 className="font-display font-bold text-sm tracking-wide text-mist-100 flex-1">WAR CHRONICLE</h2>
        {FILTERS.map(f => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`num text-[10px] font-bold tracking-[0.12em] px-2 py-1 border transition-colors ${
              filter === f.key
                ? "text-gold-300 border-gold-500/50 bg-gold-500/10"
                : "text-mist-500 border-ink-600 hover:text-mist-300 hover:border-mist-600"
            }`}
          >
            {f.label}
          </button>
        ))}
        <button
          onClick={onClear}
          title="Clear the chronicle"
          className="num text-[10px] font-bold tracking-[0.12em] px-2 py-1 border border-ink-600 text-mist-500 hover:text-blood-400 hover:border-blood-500/50 transition-colors"
        >
          CLEAR
        </button>
      </header>
      <ul className="px-4 py-3 space-y-2 max-h-[380px] overflow-y-auto">
        {shown.length === 0 && <li className="text-sm italic text-mist-500 py-2">No deeds recorded yet.</li>}
        {shown.map(e => (
          <li key={e.id} className="slide-in flex items-start gap-2.5 text-[13px] leading-snug">
            <span className={`mt-[7px] w-2 h-2 rotate-45 shrink-0 ${KIND_DOT[e.kind]}`} />
            <span className={`flex-1 ${KIND_TEXT[e.kind]}`}>{e.text}</span>
            <span className="num text-[10px] text-mist-600 shrink-0 pt-0.5">
              R{e.round} &middot; {new Date(e.stamp).toLocaleTimeString([], { hour12: false })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
