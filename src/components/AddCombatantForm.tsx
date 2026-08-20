import { useState } from "react";
import type { FormEvent } from "react";
import type { Side } from "../types";
import { rollDie } from "../lib/dice";
import { DieIcon } from "./icons";

interface Props {
  onAdd: (c: { name: string; side: Side; maxHp: number; ac: number; init: number }) => void;
}

const field =
  "bg-ink-900 border border-ink-600 focus:border-gold-500/60 outline-none text-mist-100 text-sm px-2.5 py-2 transition-colors w-full";
const label = "text-[10px] font-bold tracking-[0.22em] text-mist-500 mb-1 block";

export function AddCombatantForm({ onAdd }: Props) {
  const [name, setName] = useState("");
  const [side, setSide] = useState<Side>("foe");
  const [hp, setHp] = useState("20");
  const [ac, setAc] = useState("13");
  const [init, setInit] = useState("10");

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onAdd({
      name: trimmed,
      side,
      maxHp: Math.max(1, parseInt(hp, 10) || 1),
      ac: Math.max(0, parseInt(ac, 10) || 10),
      init: parseInt(init, 10) || 0,
    });
    setName("");
    setHp("20");
  };

  return (
    <form onSubmit={submit} className="panel panel-notch p-4 reveal" style={{ animationDelay: "120ms" }}>
      <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
        <h2 className="font-display font-bold text-mist-100 tracking-wide text-sm">MUSTER A COMBATANT</h2>
        <span className="text-[10px] tracking-[0.2em] text-mist-500 font-semibold">JOINS THE ORDER AT ONCE</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-[minmax(170px,1fr)_auto_auto_auto_auto_auto] gap-2.5 items-end">
        <div className="col-span-2 sm:col-span-1">
          <label className={label} htmlFor="mc-name">
            NAME
          </label>
          <input
            id="mc-name"
            className={field}
            placeholder="e.g. Ashen Knight"
            value={name}
            onChange={e => setName(e.target.value)}
            maxLength={26}
          />
        </div>

        <div>
          <span className={label}>SIDE</span>
          <div className="flex border border-ink-600 h-[38px]">
            <button
              type="button"
              onClick={() => setSide("ally")}
              className={`px-3 text-xs font-bold tracking-wide transition-colors ${
                side === "ally" ? "bg-steel-500/25 text-steel-400" : "text-mist-500 hover:text-mist-300"
              }`}
            >
              ALLY
            </button>
            <button
              type="button"
              onClick={() => setSide("foe")}
              className={`px-3 text-xs font-bold tracking-wide border-l border-ink-600 transition-colors ${
                side === "foe" ? "bg-ember-500/25 text-ember-400" : "text-mist-500 hover:text-mist-300"
              }`}
            >
              FOE
            </button>
          </div>
        </div>

        <div>
          <label className={label} htmlFor="mc-hp">
            MAX HP
          </label>
          <input
            id="mc-hp"
            inputMode="numeric"
            className={`${field} w-20`}
            value={hp}
            onChange={e => setHp(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
          />
        </div>

        <div>
          <label className={label} htmlFor="mc-ac">
            AC
          </label>
          <input
            id="mc-ac"
            inputMode="numeric"
            className={`${field} w-16`}
            value={ac}
            onChange={e => setAc(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
          />
        </div>

        <div>
          <label className={label} htmlFor="mc-init">
            INIT
          </label>
          <div className="flex">
            <input
              id="mc-init"
              inputMode="numeric"
              className={`${field} w-16`}
              value={init}
              onChange={e => setInit(e.target.value.replace(/[^\d-]/g, "").slice(0, 3))}
            />
            <button
              type="button"
              onClick={() => setInit(String(rollDie(20)))}
              title="Roll a d20 for initiative"
              className="px-2 border border-l-0 border-ink-600 bg-ink-800 text-gold-400 hover:bg-gold-500/15 transition-colors"
            >
              <DieIcon sides={20} className="w-4 h-4" />
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={!name.trim()}
          className="btn-ember px-5 h-[38px] text-xs font-extrabold tracking-[0.18em] disabled:opacity-50 col-span-2 sm:col-span-1"
        >
          ADD
        </button>
      </div>
    </form>
  );
}
