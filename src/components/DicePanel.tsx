import { useEffect, useState } from "react";
import type { AttackOutcome, AttackSpec, Combatant, DieSize, PoolResult } from "../types";
import { rollPool } from "../lib/dice";
import { DieIcon, SwordsIcon } from "./icons";

const DIE_SIZES: DieSize[] = [4, 6, 8, 10, 12, 20, 100];
const DMG_SIZES: DieSize[] = [4, 6, 8, 10, 12];

interface Props {
  combatants: Combatant[];
  logQuick: (r: PoolResult) => void;
  resolveAttack: (spec: AttackSpec) => AttackOutcome;
}

const OUTCOME_STYLE: Record<AttackOutcome["outcome"], { word: string; text: string; frame: string }> = {
  crit: { word: "CRITICAL HIT", text: "text-gold-300", frame: "border-gold-500/60 bg-gold-500/5" },
  hit: { word: "HIT", text: "text-ember-300", frame: "border-ember-500/50 bg-ember-500/5" },
  miss: { word: "MISS", text: "text-mist-400", frame: "border-ink-600 bg-ink-900/40" },
  fumble: { word: "FUMBLE", text: "text-blood-400", frame: "border-blood-500/60 bg-blood-500/5" },
};

const sel =
  "w-full bg-ink-900 border border-ink-600 focus:border-gold-500/60 outline-none text-mist-200 text-sm px-2 py-1.5 transition-colors";
const label = "text-[10px] font-bold tracking-[0.2em] text-mist-500 mb-1 block";

const fmtMod = (m: number) => (m >= 0 ? `+ ${m}` : `- ${Math.abs(m)}`);

function Stepper({
  label: text,
  value,
  onChange,
  min = 0,
  max = 20,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="flex flex-col">
      <span className="text-[10px] font-bold tracking-[0.2em] text-mist-500 mb-1">{text}</span>
      <div className="flex items-stretch border border-ink-600 bg-ink-900">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          className="px-2.5 text-mist-400 hover:text-ember-300 hover:bg-ink-700 transition-colors num font-bold"
          aria-label={`Decrease ${text}`}
        >
          &minus;
        </button>
        <span className="num w-9 grid place-items-center text-sm font-bold text-mist-100 border-x border-ink-600">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          className="px-2.5 text-mist-400 hover:text-moss-400 hover:bg-ink-700 transition-colors num font-bold"
          aria-label={`Increase ${text}`}
        >
          +
        </button>
      </div>
    </div>
  );
}

export function DicePanel({ combatants, logQuick, resolveAttack }: Props) {
  const [qSides, setQSides] = useState<DieSize>(20);
  const [qCount, setQCount] = useState(1);
  const [qMod, setQMod] = useState(0);
  const [qResult, setQResult] = useState<PoolResult | null>(null);
  const [qRolling, setQRolling] = useState(false);

  const living = combatants.filter(c => !c.fallen);
  const [attackerId, setAttackerId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [atkMod, setAtkMod] = useState(5);
  const [dmgCount, setDmgCount] = useState(2);
  const [dmgSides, setDmgSides] = useState<DieSize>(6);
  const [dmgMod, setDmgMod] = useState(3);
  const [atkResult, setAtkResult] = useState<AttackOutcome | null>(null);
  const [atkRolling, setAtkRolling] = useState(false);

  useEffect(() => {
    const livingIds = combatants.filter(c => !c.fallen).map(c => c.id);
    setAttackerId(prev => (livingIds.includes(prev) ? prev : livingIds[0] ?? ""));
    setTargetId(prev => (livingIds.includes(prev) ? prev : livingIds.find(id => id !== prev) ?? livingIds[0] ?? ""));
  }, [combatants]);

  const quickRoll = () => {
    if (qRolling) return;
    setQRolling(true);
    setQResult(null);
    window.setTimeout(() => {
      const r = rollPool(qCount, qSides, qMod);
      setQResult(r);
      setQRolling(false);
      logQuick(r);
    }, 480);
  };

  const rollAttack = () => {
    if (atkRolling || !targetId || attackerId === targetId) return;
    setAtkRolling(true);
    setAtkResult(null);
    window.setTimeout(() => {
      const out = resolveAttack({ attackerId, targetId, atkMod, dmgCount, dmgSides, dmgMod });
      setAtkResult(out);
      setAtkRolling(false);
    }, 620);
  };

  return (
    <section className="panel panel-notch p-4 reveal" style={{ animationDelay: "140ms" }}>
      <header className="flex items-center gap-3 pb-3.5 border-b border-ink-700">
        <span className="grid place-items-center w-9 h-9 border border-gold-500/40 bg-gold-500/10 text-gold-400 rotate-45 shrink-0">
          <DieIcon sides={20} className="w-5 h-5 -rotate-45" />
        </span>
        <div>
          <h2 className="font-display font-bold tracking-wide text-mist-100 leading-none">DICE ALTAR</h2>
          <p className="text-[10px] tracking-[0.25em] text-mist-500 font-semibold mt-1">
            ROLLS ARE LOGGED TO THE CHRONICLE
          </p>
        </div>
      </header>

      {/* quick dice */}
      <div className="pt-3.5">
        <div className="grid grid-cols-7 gap-1.5">
          {DIE_SIZES.map(s => (
            <button
              key={s}
              onClick={() => setQSides(s)}
              className={`flex flex-col items-center gap-1 py-2 border transition-all duration-150 ${
                qSides === s
                  ? "border-gold-500/70 bg-gold-500/10 text-gold-300 shadow-[0_0_16px_rgba(237,182,79,0.15)]"
                  : "border-ink-600 text-mist-500 hover:text-ember-300 hover:border-ember-500/50"
              }`}
            >
              <DieIcon sides={s} className="w-5 h-5" />
              <span className="num text-[10px] font-bold">d{s}</span>
            </button>
          ))}
        </div>

        <div className="mt-3 flex items-end gap-3">
          <Stepper label="COUNT" value={qCount} onChange={setQCount} min={1} max={12} />
          <Stepper label="MOD" value={qMod} onChange={setQMod} min={-10} max={30} />
          <button
            onClick={quickRoll}
            disabled={qRolling}
            className="btn-ember flex-1 py-2 text-xs font-extrabold tracking-[0.22em] flex items-center justify-center gap-2"
          >
            <DieIcon sides={qSides} className={`w-4 h-4 ${qRolling ? "dice-shake" : ""}`} />
            {qRolling ? "ROLLING" : "ROLL"}
          </button>
        </div>

        {(qRolling || qResult) && (
          <div
            key={`${qRolling}-${qResult?.total}-${qResult?.rolls.length}`}
            className="mt-3 border border-ink-600 bg-ink-900/60 px-3 py-2.5 flex items-center gap-3 slide-in"
          >
            {qRolling ? (
              <>
                <DieIcon sides={qSides} className="w-8 h-8 text-gold-400 dice-shake shrink-0" />
                <span className="text-sm text-mist-400 italic">The dice tumble&hellip;</span>
              </>
            ) : qResult ? (
              <>
                <span className="num text-3xl font-extrabold text-mist-100 leading-none shrink-0">
                  {qResult.total}
                </span>
                <span className="flex flex-col gap-1 min-w-0">
                  <span className="num text-[11px] text-mist-500">{qResult.formula}</span>
                  <span className="flex flex-wrap gap-1">
                    {qResult.rolls.map((r, i) => (
                      <span
                        key={i}
                        className={`num text-[11px] font-bold px-1.5 py-0.5 border ${
                          r === qSides
                            ? "text-gold-300 border-gold-500/50 bg-gold-500/10"
                            : r === 1
                              ? "text-blood-400 border-blood-500/50"
                              : "text-mist-300 border-ink-600"
                        }`}
                      >
                        {r}
                      </span>
                    ))}
                    {qMod !== 0 && (
                      <span className="num text-[11px] font-bold px-1.5 py-0.5 border border-ink-600 text-steel-400">
                        {qMod > 0 ? `+${qMod}` : qMod}
                      </span>
                    )}
                  </span>
                </span>
              </>
            ) : null}
          </div>
        )}
      </div>

      {/* attack resolution */}
      <div className="mt-5 pt-4 border-t border-ink-700">
        <h3 className="flex items-center gap-2 font-display font-bold text-sm tracking-wide text-mist-100">
          <SwordsIcon className="w-4 h-4 text-ember-400" /> ATTACK RESOLUTION
        </h3>

        {living.length === 0 ? (
          <p className="mt-3 text-sm italic text-mist-500">No living combatants — muster the field first.</p>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className={label}>ATTACKER</span>
                <select className={sel} value={attackerId} onChange={e => setAttackerId(e.target.value)}>
                  {living.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={label}>TARGET</span>
                <select className={sel} value={targetId} onChange={e => setTargetId(e.target.value)}>
                  {living.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} &middot; AC {c.ac}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-2.5 flex flex-wrap items-end gap-3">
              <label className="block">
                <span className={label}>ATK MOD</span>
                <input
                  type="number"
                  className={`${sel} num w-20 text-center`}
                  value={atkMod}
                  onChange={e => setAtkMod(parseInt(e.target.value, 10) || 0)}
                />
              </label>
              <Stepper label="DMG DICE" value={dmgCount} onChange={setDmgCount} min={1} max={12} />
              <label className="block">
                <span className={label}>DIE</span>
                <select
                  className={sel}
                  value={dmgSides}
                  onChange={e => setDmgSides(Number(e.target.value) as DieSize)}
                >
                  {DMG_SIZES.map(s => (
                    <option key={s} value={s}>
                      d{s}
                    </option>
                  ))}
                </select>
              </label>
              <Stepper label="DMG MOD" value={dmgMod} onChange={setDmgMod} min={-5} max={30} />
            </div>

            <button
              onClick={rollAttack}
              disabled={atkRolling || !targetId || attackerId === targetId}
              className="btn-ember mt-3.5 w-full py-2.5 text-xs font-extrabold tracking-[0.24em] flex items-center justify-center gap-2"
            >
              <SwordsIcon className={`w-4 h-4 ${atkRolling ? "dice-shake" : ""}`} />
              {atkRolling ? "RESOLVING" : "ROLL ATTACK"}
            </button>
            {attackerId === targetId && (
              <p className="mt-1.5 text-[11px] text-blood-400">Attacker and target must differ.</p>
            )}
          </>
        )}

        {(atkRolling || atkResult) && (
          <div
            className={`mt-3.5 border px-3.5 py-3 slide-in ${
              atkResult ? OUTCOME_STYLE[atkResult.outcome].frame : "border-ink-600 bg-ink-900/60"
            }`}
          >
            {atkRolling ? (
              <div className="flex items-center gap-3">
                <DieIcon sides={20} className="w-8 h-8 text-ember-400 dice-shake shrink-0" />
                <span className="text-sm italic text-mist-400">Steel rings&hellip;</span>
              </div>
            ) : atkResult ? (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`font-display font-black text-xl tracking-wide ${OUTCOME_STYLE[atkResult.outcome].text}`}
                  >
                    {OUTCOME_STYLE[atkResult.outcome].word}
                  </span>
                  <span className="num text-[11px] text-mist-500 shrink-0">d20 &rarr; {atkResult.attackRoll}</span>
                </div>
                <p className="num text-[12px] text-mist-400 mt-1">
                  {atkResult.attackerName} vs {atkResult.targetName} &middot; {atkResult.attackRoll}{" "}
                  {fmtMod(atkResult.attackMod)} ={" "}
                  <span className="text-mist-200 font-bold">{atkResult.attackTotal}</span> against AC{" "}
                  {atkResult.targetAC}
                </p>
                {atkResult.damage && (
                  <p className="num text-[12px] mt-1 text-mist-300">
                    Damage {atkResult.damage.formula} &rarr;{" "}
                    <span
                      className={`font-extrabold ${
                        atkResult.outcome === "crit" ? "text-gold-300" : "text-ember-300"
                      }`}
                    >
                      {atkResult.applied}
                    </span>{" "}
                    <span className="text-mist-500">[{atkResult.damage.rolls.join(", ")}]</span>
                  </p>
                )}
                {atkResult.killed && (
                  <p className="font-display font-bold text-blood-400 text-sm mt-1.5 tracking-[0.2em]">
                    {atkResult.targetName} IS SLAIN
                  </p>
                )}
              </>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
