/**
 * VTT Serverless - Main Entry Point
 */

import "./styles/main.css";
import { eventBus } from "./core/event-bus.js";
import { Hooks } from "./core/hooks.js";
import type { Scene } from "./core/types.js";
import { CanvasApp, GridLayer, TokenLayer, BackgroundLayer } from "./canvas/index.js";

console.log("VTT Serverless initializing...");

let canvasApp: CanvasApp | null = null;

async function initCanvas(): Promise<void> {
  const canvasElement = document.getElementById("game-canvas") as HTMLCanvasElement;
  if (!canvasElement) return;

  canvasApp = new CanvasApp({
    backgroundColor: 0x2d2d2d,
    gridColor: 0x444444,
    gridSize: 100,
  });

  await canvasApp.init(canvasElement, window.innerWidth, window.innerHeight);

  // Add layers per §9 layer order
  const backgroundLayer = new BackgroundLayer({ sceneId: "demo" });
  const gridLayer = new GridLayer({
    gridSize: 100,
    gridType: "square",
    gridColor: 0x444444,
    gridAlpha: 0.5,
  });
  const tokenLayer = new TokenLayer({ gridSize: 100 });

  canvasApp.container.addChild(backgroundLayer);
  canvasApp.container.addChild(gridLayer);
  canvasApp.container.addChild(tokenLayer);

  // Draw grid
  gridLayer.draw(window.innerWidth, window.innerHeight);

  // Add some demo tokens
  const demoTokens = [
    { _id: "token1", name: "Hero 1", x: 2, y: 3, rotation: 0, img: "", vision: { enabled: false }, disposition: 1, hidden: false, lockRotation: false, light: {}, flags: {}, system: {} },
    { _id: "token2", name: "Hero 2", x: 5, y: 3, rotation: 0, img: "", vision: { enabled: false }, disposition: 1, hidden: false, lockRotation: false, light: {}, flags: {}, system: {} },
    { _id: "token3", name: "Villain", x: 8, y: 5, rotation: 0, img: "", vision: { enabled: false }, disposition: -1, hidden: false, lockRotation: false, light: {}, flags: {}, system: {} },
  ];

  for (const token of demoTokens) {
    tokenLayer.addToken(token as any);
  }

  // Emit canvas init event
  eventBus.emit("canvas:init", { sceneId: "demo" });

  // Call hooks for initialization
  const mockScene: Partial<Scene> = {
    _id: "demo",
    type: "Scene",
    name: "Demo Scene",
    ownership: { default: 0 },
    flags: {},
    system: { grid: { type: "square", distance: 5, units: "ft" } } as any,
  };
  Hooks.callAll("canvasInit", mockScene as Scene);

  console.log("Canvas initialized with", demoTokens.length, "tokens");
}

// Handle window resize
window.addEventListener("resize", () => {
  if (canvasApp) {
    canvasApp.resize(window.innerWidth, window.innerHeight);
    // Redraw grid on resize
    const gridLayer = canvasApp.container.getChildAt(1) as GridLayer;
    if (gridLayer) {
      gridLayer.draw(window.innerWidth, window.innerHeight);
    }
  }
});

// Initialize canvas on load
initCanvas().catch(console.error);

const app = document.getElementById("app");
if (app) {
  app.innerHTML = `
    <div style="position: fixed; top: 0; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column;">
      <header style="background: #1a1a1a; padding: 0.5rem 1rem; display: flex; justify-content: space-between; align-items: center; z-index: 100;">
        <h1 style="color: #fff; font-size: 1.2rem; margin: 0;">VTT Serverless</h1>
        <nav style="display: flex; gap: 0.5rem;">
          <button onclick="location.hash='#host'" style="padding: 0.5rem 1rem; background: #4a9eff; color: white; border: none; border-radius: 4px; cursor: pointer;">Host</button>
          <button onclick="location.hash='#join'" style="padding: 0.5rem 1rem; background: #4a9eff; color: white; border: none; border-radius: 4px; cursor: pointer;">Join</button>
        </nav>
      </header>
      <main style="flex: 1; position: relative;">
        <canvas id="game-canvas" style="display: block; width: 100%; height: 100%;"></canvas>
      </main>
      <footer style="background: #1a1a1a; padding: 0.5rem 1rem; color: #888; font-size: 0.8rem;">
        <span>Milestone 1 - Canvas Layer Active</span>
        <span style="margin-left: 1rem;">✓ PixiJS v8</span>
        <span style="margin-left: 1rem;">✓ Grid Layer</span>
        <span style="margin-left: 1rem;">✓ Token Layer</span>
        <span style="margin-left: 1rem;">✓ ${3} tokens rendered</span>
      </footer>
    </div>
  `;
}
