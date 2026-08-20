import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { AttackOutcome, AttackSpec, Combatant, LogEntry, LogKind, PoolResult, Side } from "./types";
import { rollDie, rollPool, sampleEncounter, uid } from "./lib/dice";
import { InitiativeTrack } from "./components/InitiativeTrack";
import { CombatantCard } from "./components/CombatantCard";
import { DicePanel } from "./components/DicePanel";
import { BattleLog } from "./components/BattleLog";
import { AddCombatantForm } from "./components/AddCombatantForm";
import { ArrowLeftIcon, ArrowRightIcon, DieIcon, ResetIcon, ShieldIcon, SwordsIcon } from "./components/icons";

interface SavedState {
  combatants: Combatant[];
  round: number;
  activeId: string | null;
  started: boolean;
  skipFallen: boolean;
  log: LogEntry[];
}

const LS_KEY = "emberfall-combat-v1";

function loadInitial(): SavedState {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as SavedState;
      if (p && Array.isArray(p.combatants) && Array.isArray(p.log)) return p;
    }
  } catch {
    /* corrupted save — start fresh */
  }
  return {
    combatants: sampleEncounter(),
    round: 0,
    activeId: null,
    started: false,
    skipFallen: true,
    log: [
      {
        id: uid(),
        kind: "system",
        text: "Table readied. A sample skirmish awaits — sound the horn when ready.",
        round: 0,
        stamp: Date.now(),
      },
    ],
  };
}

interface EmberSpec {
  key: number;
  left: number;
  size: number;
  dur: number;
  delay: number;
  ex: number;
  op: number;
}

const makeEmbers = (): EmberSpec[] =>
  Array.from({ length: 18 }, (_, i) => ({
    key: i,
    left: Math.random() * 100,
    size: 2 + Math.random() * 4,
    dur: 9 + Math.random() * 15,
    delay: -Math.random() * 22,
    ex: Math.random() * 90 - 45,
    op: 0.2 + Math.random() * 0.45,
  }));

export default function App() {
  const [initial] = useState(loadInitial);
  const [combatants, setCombatants] = useState<Combatant[]>(initial.combatants);
  const [round, setRound] = useState(initial.round);
  const [activeId, setActiveId] = useState<string | null>(initial.activeId);
  const [started, setStarted] = useState(initial.started);
  const [skipFallen, setSkipFallen] = useState(initial.skipFallen);
  const [log, setLog] = useState<LogEntry[]>(initial.log);
  const [showReset, setShowReset] = useState(false);
  const embers = useMemo(makeEmbers, []);

  /* ---------- persistence ---------- */
  useEffect(() => {
    const data: SavedState = { combatants, round, activeId, started, skipFallen, log: log.slice(0, 250) };
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(data));
    } catch {
      /* storage unavailable */
    }
  }, [combatants, round, activeId, started, skipFallen, log]);

  /* ---------- helpers ---------- */
  const pushLog = (kind: LogKind, text: string, roundAt?: number) => {
    const entry: LogEntry = { id: uid(), kind, text, round: roundAt ?? round, stamp: Date.now() };
    setLog(prev => [entry, ...prev].slice(0, 250));
  };

  const order = useMemo(
    () => [...combatants].sort((a, b) => b.init - a.init || a.name.localeCompare(b.name)),
    [combatants]
  );
  const queue = useMemo(() => (skipFallen ? order.filter(c => !c.fallen) : order), [order, skipFallen]);
  const activeIdx = queue.findIndex(c => c.id === activeId);
  const active = activeIdx >= 0 ? queue[activeIdx] ?? null : null;
  const aliveCount = combatants.filter(c => !c.fallen).length;

  /* ---------- turn engine ---------- */
  const beginCombat = () => {
    const first = queue[0];
    if (!first || started) return;
    setStarted(true);
    setRound(1);
    setActiveId(first.id);
    pushLog("round", `The horn sounds — Round 1. ${first.name} acts first.`, 1);
  };

  const nextTurn = () => {
    if (!started || queue.length === 0) return;
    const nxt = (activeIdx + 1) % queue.length;
    if (nxt === 0) {
      const r = round + 1;
      setRound(r);
      const first = queue[0];
      if (first) setActiveId(first.id);
      pushLog("round", `Round ${r} — blades turn again.`, r);
    } else {
      const c = queue[nxt];
      if (c) setActiveId(c.id);
    }
  };

  const prevTurn = () => {
    if (!started || queue.length === 0) return;
    const prv = (activeIdx - 1 + queue.length) % queue.length;
    const c = queue[prv];
    if (prv === queue.length - 1) {
      const r = Math.max(1, round - 1);
      setRound(r);
      if (c) setActiveId(c.id);
      pushLog("round", `Time bends back — Round ${r}.`, r);
    } else if (c) {
      setActiveId(c.id);
    }
  };

  const jumpTo = (id: string) => {
    if (!started) return;
    if (queue.some(c => c.id === id)) setActiveId(id);
  };

  /* ---------- combat actions ---------- */
  const dealDamage = (id: string, amount: number, source?: string, silent = false): boolean => {
    const c = combatants.find(x => x.id === id);
    if (!c || amount <= 0) return false;
    const hp = Math.max(0, c.hp - amount);
    const killed = hp === 0 && !c.fallen;
    setCombatants(prev => prev.map(x => (x.id === id ? { ...x, hp, fallen: hp === 0 } : x)));
    if (!silent) pushLog("damage", `${c.name} takes ${amount} damage${source ? ` from ${source}` : ""} (${c.hp} → ${hp}).`);
    if (killed) pushLog("death", `${c.name} falls. The field grows quieter.`);
    return killed;
  };

  const healHp = (id: string, amount: number) => {
    const c = combatants.find(x => x.id === id);
    if (!c || amount <= 0) return;
    if (c.fallen) {
      const hp = Math.min(c.maxHp, amount);
      setCombatants(prev => prev.map(x => (x.id === id ? { ...x, hp, fallen: false } : x)));
      pushLog("join", `${c.name} is revived with ${hp} HP — back in the fight!`);
      return;
    }
    if (c.hp >= c.maxHp) {
      pushLog("heal", `${c.name} is already at full strength.`);
      return;
    }
    const hp = Math.min(c.maxHp, c.hp + amount);
    setCombatants(prev => prev.map(x => (x.id === id ? { ...x, hp } : x)));
    pushLog("heal", `${c.name} recovers ${hp - c.hp} HP (${c.hp} → ${hp}).`);
  };

  const addCombatant = (data: { name: string; side: Side; maxHp: number; ac: number; init: number }) => {
    const c: Combatant = { ...data, id: uid(), hp: data.maxHp, conditions: [], fallen: false };
    setCombatants(prev => [...prev, c]);
    pushLog("join", `${c.name} joins the fray — AC ${c.ac}, ${c.maxHp} HP, initiative ${c.init}.`);
  };

  const removeCombatant = (id: string) => {
    const c = combatants.find(x => x.id === id);
    if (!c) return;
    const rest = combatants.filter(x => x.id !== id);
    setCombatants(rest);
    pushLog("system", `${c.name} is struck from the muster.`);
    if (activeId === id) {
      const q = (skipFallen ? rest.filter(x => !x.fallen) : rest).sort(
        (a, b) => b.init - a.init || a.name.localeCompare(b.name)
      );
      setActiveId(q.length > 0 ? q[0]?.id ?? null : null);
    }
  };

  const toggleCondition = (id: string, cond: string) => {
    setCombatants(prev =>
      prev.map(x =>
        x.id === id
          ? {
              ...x,
              conditions: x.conditions.includes(cond)
                ? x.conditions.filter(k => k !== cond)
                : [...x.conditions, cond],
            }
          : x
      )
    );
  };

  const rerollInit = (id: string) => {
    const c = combatants.find(x => x.id === id);
    if (!c) return;
    const n = rollDie(20);
    setCombatants(prev => prev.map(x => (x.id === id ? { ...x, init: n } : x)));
    pushLog("system", `${c.name} re-rolls initiative — now ${n}.`);
  };

  const logQuick = (r: PoolResult) => {
    pushLog("system", `Dice altar: ${r.formula} → ${r.total} [${r.rolls.join(", ")}].`);
  };

  const resolveAttack = (spec: AttackSpec): AttackOutcome => {
    const attacker = combatants.find(c => c.id === spec.attackerId);
    const target = combatants.find(c => c.id === spec.targetId);
    const attackerName = attacker?.name ?? "A nameless blade";
    const targetName = target?.name ?? "the foe";
    const targetAC = target?.ac ?? 10;
    const attackRoll = rollDie(20);
    const attackTotal = attackRoll + spec.atkMod;

    let outcome: AttackOutcome["outcome"];
    if (attackRoll === 20) outcome = "crit";
    else if (attackRoll === 1) outcome = "fumble";
    else outcome = attackTotal >= targetAC ? "hit" : "miss";

    const out: AttackOutcome = {
      attackRoll,
      attackMod: spec.atkMod,
      attackTotal,
      targetAC,
      attackerName,
      targetName,
      outcome,
    };

    if ((outcome === "hit" || outcome === "crit") && target) {
      const pool = rollPool(spec.dmgCount, spec.dmgSides, spec.dmgMod);
      const dmgTotal =
        outcome === "crit" ? pool.rolls.reduce((a, b) => a + b, 0) * 2 + spec.dmgMod : pool.total;
      const killed = dealDamage(target.id, dmgTotal, attackerName, true);
      out.damage = { ...pool, total: dmgTotal };
      out.applied = dmgTotal;
      out.killed = killed;
      if (outcome === "crit") {
        pushLog(
          "crit",
          `${attackerName} CRITS ${targetName} — ${pool.formula} doubled for ${dmgTotal} damage.${
            killed ? ` ${targetName} is slain!` : ""
          }`
        );
      } else {
        pushLog("hit", `${attackerName} hits ${targetName} (${attackTotal} vs AC ${targetAC}) for ${dmgTotal} damage.`);
      }
    } else if (outcome === "fumble") {
      pushLog("fumble", `${attackerName} fumbles against ${targetName} — a natural 1.`);
    } else {
      pushLog("miss", `${attackerName} attacks ${targetName} — ${attackTotal} vs AC ${targetAC}. A miss.`);
    }
    return out;
  };

  /* ---------- table reset ---------- */
  const resetToSample = () => {
    setCombatants(sampleEncounter());
    setRound(0);
    setActiveId(null);
    setStarted(false);
    setShowReset(false);
    pushLog("system", "The table is reset — a fresh sample skirmish is mustered.", 0);
  };

  const clearTable = () => {
    setCombatants([]);
    setRound(0);
    setActiveId(null);
    setStarted(false);
    setShowReset(false);
    pushLog("system", "The field is cleared. Only the wind remains.", 0);
  };

  const clearLog = () => {
    setLog([{ id: uid(), kind: "system", text: "The chronicle is wiped clean.", round, stamp: Date.now() }]);
  };

  /* ---------- keyboard ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(t.tagName)) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!started) beginCombat();
        else nextTurn();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /* ---------- render ---------- */
  return (
    <div className="battlefield min-h-screen relative overflow-x-hidden">
      <div className="vignette" />
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        {embers.map(p => (
          <span
            key={p.key}
            className="ember"
            style={
              {
                left: `${p.left}%`,
                width: p.size,
                height: p.size,
                animationDuration: `${p.dur}s`,
                animationDelay: `${p.delay}s`,
                "--ex": `${p.ex}px`,
                "--eo": p.op,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* header */}
      <header className="relative z-10 border-b border-ink-700/70 bg-ink-900/75 backdrop-blur-sm">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-3.5 flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="grid place-items-center w-10 h-10 border border-gold-500/50 bg-gold-500/10 text-gold-400 rotate-45 shrink-0">
              <DieIcon sides={20} className="w-5 h-5 -rotate-45" />
            </span>
            <div>
              <h1 className="font-display font-black text-xl tracking-[0.16em] text-mist-100 leading-none">
                EMBERFALL
              </h1>
              <p className="text-[10px] font-semibold tracking-[0.3em] text-mist-500 mt-1">
                COMBAT RESOLUTION CONSOLE
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 sm:gap-5 ml-auto">
            <div className="text-right">
              <p className="text-[10px] font-bold tracking-[0.3em] text-mist-500">ROUND</p>
              <p className="font-display font-black text-3xl leading-none text-gold-400">
                {started ? round : "—"}
              </p>
            </div>
            <div className="h-10 w-px bg-ink-600 hidden sm:block" />
            <div className="text-right hidden md:block">
              <p className="text-[10px] font-bold tracking-[0.3em] text-mist-500">STANDING</p>
              <p className="num text-lg font-bold text-mist-200 leading-tight">
                {aliveCount}
                <span className="text-mist-500 font-semibold">/{combatants.length}</span>
              </p>
            </div>
            <button
              onClick={() => setSkipFallen(s => !s)}
              className="flex items-center gap-2 group"
              title="Toggle skipping fallen combatants in the turn order"
            >
              <span
                className={`relative w-9 h-5 border transition-colors ${
                  skipFallen ? "bg-ember-500/25 border-ember-500/70" : "bg-ink-800 border-ink-600"
                }`}
              >
                <span
                  className={`absolute top-[3px] w-3 h-3 transition-all duration-200 ${
                    skipFallen ? "left-[19px] bg-ember-400" : "left-[3px] bg-mist-500"
                  }`}
                />
              </span>
              <span className="text-[10px] font-bold tracking-[0.2em] text-mist-500 group-hover:text-mist-300 transition-colors hidden sm:inline">
                SKIP FALLEN
              </span>
            </button>
            <button
              onClick={() => setShowReset(true)}
              className="btn-ghost px-3 py-2 text-[10px] font-extrabold tracking-[0.2em] flex items-center gap-1.5"
            >
              <ResetIcon className="w-3.5 h-3.5" /> RESET
            </button>
          </div>
        </div>
      </header>

      {/* main */}
      <main className="relative z-10 mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_390px] gap-6 items-start">
        <div className="flex flex-col gap-5 min-w-0">
          <InitiativeTrack order={order} activeId={activeId} started={started} onJump={jumpTo} />

          {/* command banner */}
          {started && active ? (
            <section
              className="panel panel-notch p-4 sm:p-5 flex items-center gap-4 flex-wrap reveal"
              style={{ animationDelay: "80ms" }}
            >
              <div className="flex-1 min-w-[220px]">
                <p className="text-[10px] font-bold tracking-[0.3em] text-mist-500">
                  NOW ACTING &middot; ROUND {round}
                </p>
                <h2 className="font-display font-black text-2xl sm:text-3xl text-mist-100 leading-tight mt-0.5">
                  {active.name}
                  <span className="text-gold-400">&rsquo;s</span> move
                </h2>
                <p className="num text-xs text-mist-400 mt-1">
                  <span className={active.hp / Math.max(1, active.maxHp) > 0.3 ? "text-moss-400" : "text-blood-400"}>
                    {active.hp}/{active.maxHp} HP
                  </span>
                  <span className="mx-1.5 text-mist-600">&middot;</span>AC {active.ac}
                  {active.conditions.length > 0 && (
                    <>
                      <span className="mx-1.5 text-mist-600">&middot;</span>
                      <span className="text-gold-300">{active.conditions.join(", ")}</span>
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={prevTurn}
                  className="btn-ghost px-3.5 py-2.5 text-[11px] font-extrabold tracking-[0.18em] flex items-center gap-1.5"
                >
                  <ArrowLeftIcon className="w-3.5 h-3.5" /> PREV
                </button>
                <button
                  onClick={nextTurn}
                  className="btn-ember px-5 py-2.5 text-[11px] font-extrabold tracking-[0.2em] flex items-center gap-2"
                >
                  NEXT TURN <ArrowRightIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </section>
          ) : started && !active ? (
            <section className="panel p-4 flex items-center justify-between gap-3 flex-wrap reveal">
              <p className="text-sm text-mist-400 italic">
                The turn is adrift — press next to find whoever still stands.
              </p>
              <button
                onClick={nextTurn}
                className="btn-ember px-5 py-2 text-[11px] font-extrabold tracking-[0.2em] flex items-center gap-2"
              >
                NEXT TURN <ArrowRightIcon className="w-3.5 h-3.5" />
              </button>
            </section>
          ) : combatants.length > 0 ? (
            <section
              className="panel panel-notch p-5 flex items-center justify-between gap-4 flex-wrap reveal"
              style={{ animationDelay: "80ms" }}
            >
              <div>
                <h2 className="font-display font-bold text-xl text-mist-100">The lines are drawn.</h2>
                <p className="text-sm text-mist-400 mt-0.5">Initiative is set — sound the horn to open Round 1.</p>
              </div>
              <button
                onClick={beginCombat}
                className="btn-ember px-6 py-3 text-xs font-extrabold tracking-[0.22em] flex items-center gap-2"
              >
                <SwordsIcon className="w-4 h-4" /> SOUND THE HORN
              </button>
            </section>
          ) : null}

          <AddCombatantForm onAdd={addCombatant} />

          {combatants.length === 0 ? (
            <section className="panel p-10 text-center reveal" style={{ animationDelay: "160ms" }}>
              <ShieldIcon className="w-10 h-10 text-mist-600 mx-auto" />
              <h3 className="font-display font-bold text-xl text-mist-200 mt-3">The field lies empty</h3>
              <p className="text-sm text-mist-500 mt-1 max-w-sm mx-auto">
                Muster a combatant above, or summon the sample skirmish to see the console in full cry.
              </p>
              <button
                onClick={resetToSample}
                className="btn-ghost mt-4 px-5 py-2 text-[11px] font-extrabold tracking-[0.18em]"
              >
                LOAD SAMPLE BATTLE
              </button>
            </section>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {order.map((c, i) => (
                <div key={c.id} className="reveal" style={{ animationDelay: `${140 + i * 60}ms` }}>
                  <CombatantCard
                    c={c}
                    active={started && c.id === activeId}
                    onDamage={(id, n) => dealDamage(id, n)}
                    onHeal={healHp}
                    onToggleCondition={toggleCondition}
                    onRemove={removeCombatant}
                    onRerollInit={rerollInit}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <aside className="flex flex-col gap-5 xl:sticky xl:top-5 min-w-0">
          <DicePanel combatants={combatants} logQuick={logQuick} resolveAttack={resolveAttack} />
          <BattleLog log={log} onClear={clearLog} />
        </aside>
      </main>

      {/* footer */}
      <footer className="relative z-10 border-t border-ink-700/70 mt-2">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-4 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-[11px] text-mist-500">
          <span>
            <kbd>Space</kbd> begin / next turn
          </span>
          <span>Click an initiative chip to seize the turn</span>
          <span>Progress auto-saves to this browser</span>
          <span className="ml-auto num text-[10px] tracking-[0.28em] text-mist-600 font-bold">
            EMBERFALL &middot; TABLE TOOLS
          </span>
        </div>
      </footer>

      {/* reset modal */}
      {showReset && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4">
          <button
            className="absolute inset-0 bg-ink-950/80 backdrop-blur-[3px]"
            aria-label="Cancel reset"
            onClick={() => setShowReset(false)}
          />
          <div className="relative panel panel-notch p-6 w-full max-w-md slide-up">
            <h2 className="font-display font-black text-xl text-mist-100">Reset the table?</h2>
            <p className="text-sm text-mist-400 mt-1.5">
              The current battle ends and a fresh muster takes the field. The chronicle keeps recording.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                onClick={resetToSample}
                className="btn-ember px-4 py-2.5 text-[11px] font-extrabold tracking-[0.2em]"
              >
                RESET WITH SAMPLE BATTLE
              </button>
              <button
                onClick={clearTable}
                className="btn-ghost px-4 py-2.5 text-[11px] font-extrabold tracking-[0.2em] hover:text-blood-400! hover:border-blood-500/60!"
              >
                EMPTY THE FIELD
              </button>
              <button
                onClick={() => setShowReset(false)}
                className="px-4 py-2 text-[11px] font-bold tracking-[0.2em] text-mist-500 hover:text-mist-300 transition-colors"
              >
                KEEP FIGHTING
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
