import { useRef, useState } from "react";
import resolverHtml from "./legacy/combat_resolver_3.html?raw";

function SwordsEmblem({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 5 L16 16" />
      <path d="M19 5 L8 16" />
      <path d="M14 18 L18 14" />
      <path d="M6 14 L10 18" />
      <path d="M16.5 16.5 L19.5 19.5" />
      <path d="M7.5 16.5 L4.5 19.5" />
    </svg>
  );
}

function ArrowOutIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 17 L17 7" />
      <path d="M9 7 H17 V15" />
    </svg>
  );
}

function ResetIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 5 V10 H9" />
      <path d="M4.6 10 A8 8 0 1 1 6.2 16.6" />
    </svg>
  );
}

const TAGS = ["LIVE CANVAS", "SEEDED RNG", "PF1e RAW", "MONTE CARLO"];

export default function App() {
  const [frameKey, setFrameKey] = useState(0);
  const blobUrlRef = useRef<string | null>(null);

  const openStandalone = () => {
    if (!blobUrlRef.current) {
      blobUrlRef.current = URL.createObjectURL(new Blob([resolverHtml], { type: "text/html" }));
    }
    window.open(blobUrlRef.current, "_blank", "noopener");
  };

  return (
    <div className="h-full flex flex-col">
      {/* ============ command bar ============ */}
      <header className="warbar shrink-0">
        <div className="flex items-center gap-3 px-4 h-[64px]">
          <span className="emblem">
            <SwordsEmblem />
          </span>

          <div className="min-w-0">
            <p className="overline">
              healersimulator-blip <span className="sep">·</span> combat_resolution_system{" "}
              <span className="sep hidden sm:inline">·</span>{" "}
              <span className="hidden sm:inline">combat_resolver_3.html</span>
            </p>
            <h1 className="title">
              <span className="text-gold-400">Pathfinder 1e</span> Mass Combat Resolver
            </h1>
            <p className="sub">
              formation-aware movement with lateral slide · RAW action economy · user-timed spell layer · Monte Carlo batch engine
            </p>
          </div>

          <div className="flex-1" />

          <div className="hidden lg:flex items-center gap-1.5 mr-2">
            {TAGS.map(t => (
              <span key={t} className="tagplate">
                {t}
              </span>
            ))}
          </div>

          <button onClick={openStandalone} className="btn-plate group" title="Open the resolver in its own window">
            Open standalone <ArrowOutIcon className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
          <button
            onClick={() => setFrameKey(k => k + 1)}
            className="btn-ember group"
            title="Redeploy armies and restart the simulation"
          >
            <ResetIcon className="w-3.5 h-3.5 transition-transform duration-500 group-hover:-rotate-180" /> Restart sim
          </button>
        </div>
        <div className="hairline" />
      </header>

      {/* ============ embedded simulator ============ */}
      <main className="flex-1 min-h-0 relative">
        <iframe
          key={frameKey}
          title="Pathfinder 1e Mass Combat Resolver"
          srcDoc={resolverHtml}
          className="w-full h-full border-0 block simframe"
        />
      </main>

      <div className="vignette" aria-hidden />
    </div>
  );
}
