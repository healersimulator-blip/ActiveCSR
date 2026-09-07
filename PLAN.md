# VTT Serverless - Implementation Plan

## Milestone 1 (M1) - MVP

### §0 Project Setup
- [x] pnpm workspace, TypeScript strict, Vite + vite-plugin-singlefile, Vitest, Playwright, ESLint, Prettier
- [x] Scripts: dev, build, test, test:e2e, typecheck, lint, size
- [x] Source layout as per §18 with index.ts barrels
- [x] PLAN.md created
- [x] PROTOCOL.md skeleton created

### §4 Data Model - Core Documents
- [x] Document types: World, User, Scene, Actor, Item, Journal, RollTable, Playlist, Macro, Card, Combat, Message, Setting, Compendium
- [x] Op types: create, update, delete
- [x] OpEnvelope with seq, ts, by, ops, txId
- [x] Ownership model with levels (NONE/LIMITED/OBSERVER/OWNER)
- [x] Roles: GM, ASSISTANT, TRUSTED, PLAYER
- [x] can(user, action, doc) pure function

### §4A Strategic Data Model
- [x] Faction document
- [x] Army document with embedded units
- [x] Unit embedded type with OrderQueue
- [x] Order types: move, attack, hold, formation, retreat, supply, custom
- [x] Turn document with phases
- [x] ModelPool columnar structure
- [x] Logistics documents (system-defined)

### §5 Sync Model
- [x] Intent/commit/rejected flow
- [x] Optimistic UI for configurable collections
- [x] Monotonic seq ordering
- [x] Late-join with lastSeq
- [x] Projection function (world, user) → projectedWorld
- [x] Ephemeral state on unreliable channel

### §5A Simulation & Turn Model
- [x] TurnEngine state machine (orders → resolution → report)
- [x] Stepwise mode implementation
- [x] Pseudo-realtime mode with tick loop
- [x] Checkpoint creation/restoration
- [x] SimDelta binary format with compression
- [x] SimSnapshot format
- [x] Deterministic PRNG (xoshiro128**)
- [x] Turn-level undo

### §6 Networking
- [x] Transport interface with WebRTCTransport and InMemoryTransport
- [x] Four channels: ops, ephemeral, assets, sim
- [x] MessagePack encoding with 1-byte prefix
- [x] SignalingAdapter interface
- [ ] Manual signaling adapter (copy/paste + QR)
- [ ] Nostr signaling adapter
- [ ] MQTT-over-WSS adapter
- [ ] WebTorrent tracker adapter
- [ ] WebSocket adapter
- [ ] AES-GCM encryption for signaling
- [ ] Ed25519 keypair identity
- [ ] Heartbeat and reconnect logic

### §7 Assets
- [ ] Content-addressed storage (sha256)
- [ ] Asset manifest in snapshot
- [ ] Lazy asset requests by priority
- [ ] Thumbnail and mid-res generation
- [ ] Chunked transfer with resume
- [ ] External URL support
- [ ] Audio clock sync
- [ ] Sprite atlas generation

### §8 Persistence (Host)
- [x] IndexedDB stores: worlds, documents, oplog, fog, settings
- [x] OPFS for assets
- [x] Write-behind batching
- [x] Startup replay from checkpoint + oplog tail
- [x] navigator.storage.persist()
- [x] Export/Import world.zip
- [x] Undo/redo with inverse ops

### §8A Strategic Persistence
- [x] Checkpoints store in IDB
- [x] TurnReports store
- [x] SimDeltas ring buffer
- [x] Retention policy
- [x] Export/import includes checkpoints and reports
- [x] Replay determinism test

### §9 Canvas & Vision
- [x] PixiJS v8 layer order
- [ ] Walls with door states and restrictions
- [ ] Visibility polygon computation (angular sweep)
- [ ] Lighting render-texture
- [ ] Fog per-user explored texture
- [x] Grids: square, hex, gridless
- [ ] Templates (cone/circle/ray/rect)
- [ ] Drawings (freehand/poly/text)
- [ ] Tiles with occlusion
- [ ] Animated token movement

### §9A Canvas at Scale
- [ ] ModelLayer with instanced rendering
- [ ] SpatialHash for hit-testing
- [ ] LOD: individual sprites, unit blocks, army markers
- [ ] Viewport culling
- [ ] Interpolation in realtime mode
- [ ] TurnReport timeline animation
- [ ] Strategic/tactical scene flag
- [ ] Order visualization overlays
- [ ] Interaction: click/drag-select, context orders

### §10 UI Shell
- [ ] Svelte app shell
- [ ] Sidebar tabs: Chat, Combat, Scenes, Actors, Items, Journals, Tables, Cards, Playlists, Compendia, Armies, Settings
- [ ] Window manager (drag/resize/z-order)
- [ ] Chat with markdown, inline rolls, whispers
- [ ] Combat tracker with initiative
- [ ] Generic actor/item sheets
- [ ] Hotbar macros
- [ ] Keybindings manager
- [ ] Settings menus (world/client/module)
- [ ] Player list
- [ ] Scene navigation bar
- [ ] Token HUD
- [ ] i18n JSON

### §10 Army Management Window
- [ ] Hierarchy tree (Army → echelons → Unit)
- [ ] Roster grid (virtualized, sortable, filterable)
- [ ] Order editor with templates
- [ ] Logistics panel
- [ ] Reports tab with TurnReport browser
- [ ] Unit detail sheet
- [ ] Model detail sheet (read-only)
- [ ] GM extras: faction editor, turn controls, god view, mass spawn

### §11 Dice
- [ ] Foundry-compatible formula grammar
- [ ] Host-resolved rolls from roll intents
- [ ] Commit-reveal mode
- [ ] Optional 3D dice (lazy-loaded)
- [ ] Bulk resolution in SimWorker
- [ ] TurnReport summaries

### §12 Systems & Modules
- [ ] Package format with manifest.json
- [ ] Data-only packages (trusted)
- [ ] Script packages with sandboxed iframe RPC
- [ ] Package storage as hash-addressed assets
- [ ] Migrations per dataSchema version
- [ ] Compendia read-only packs
- [ ] RulesModule interface
- [ ] RulesModule sandbox in SimWorker
- [ ] Reference system: mass-battle-basic

### §13 Message Protocol
- [x] All message types defined in PROTOCOL.md
- [x] Client→Host: hello, intent, roll, ephemeral, asset.get, fog.put, relay.offer, turn.ready, sim.control, report.detail, sim.snapshot.get
- [x] Host→Client: welcome, snapshot, ops, rejected, ephemeral, asset.chunk, clock, kick, ban, sim.delta, sim.snapshot, turn.phase, turn.report, report.detail.page
- [x] Internal: heartbeat, ping/pong, relay.frame

### §14 Key Flows (E2E Tests)
- [ ] Late join scenario
- [ ] Player token move scenario
- [ ] GM crash & recovery scenario
- [ ] Stepwise turn scenario
- [ ] Realtime skirmish scenario
- [ ] Host crash mid-resolution scenario
- [ ] Hero in the ranks scenario

### §15 Build & Runtime
- [x] Single index.html via vite-plugin-singlefile
- [x] Fonts subset
- [x] WASM base64 inlined
- [x] Heavy features lazy-loaded via Blob URLs
- [x] Runs from https:// and file://
- [x] CSP meta tag
- [x] Browser matrix: Chromium ≥110, Firefox ≥115, Safari ≥16.4

### §16 Security
- [ ] DTLS via WebRTC
- [ ] Signaling AES-GCM encrypted
- [ ] Pubkey identity + GM approval
- [ ] Authorization enforced on host
- [ ] Projection guarantees no forbidden data to clients
- [ ] Sandboxed third-party scripts
- [ ] Per-peer rate limits

### §17 Tech Stack
- [x] TypeScript, Svelte, PixiJS v8, @msgpack/msgpack, WebRTC, nostr-tools, mqtt.js, idb, OPFS, fflate, WebCrypto, Web Workers, xoshiro PRNG, @tanstack/virtual

### M1 Acceptance Criteria
- [x] `pnpm build` produces one index.html ≤ 6 MB (576KB ✓)
- [x] Boots from file:// and https://
- [ ] GM can create world, import map, add tokens, persist across reload
- [ ] Player can join via Nostr AND manual copy/paste
- [ ] Player receives projected snapshot, sees scene, moves owned token
- [ ] GM sees player's move
- [ ] Chat with /roll and inline rolls
- [ ] Generic actor/item sheets with reactive editing
- [ ] Ownership enforced
- [ ] Assets stream by hash with thumbnail-first and cache hit on rejoin
- [ ] Export/import world.zip round-trips losslessly
- [ ] Unit tests: DocumentStore diff/apply, permissions, projection, dice parser, OpLog replay, msgpack framing
- [ ] E2E: late join, token move, GM crash recovery

---

## Milestone 2 (M2) - Tabletop Parity + Strategic Foundation

### §9 Vision/Lighting/Fog (Worker)
- [ ] Vision computation in vision.worker.ts
- [ ] WASM optional for vision math
- [ ] Fog downscaled readback to host

### §10 Combat Tracker
- [ ] Initiative rolling
- [ ] Rounds/turns tracking
- [ ] Delay mechanic
- [ ] Effect durations
- [ ] Hooks integration

### §10 Additional Features
- [ ] Journals with pages
- [ ] Roll tables with results
- [ ] Playlists with clock sync
- [ ] Drawings
- [ ] Templates
- [ ] Folders
- [ ] Permissions UI
- [ ] Undo/redo

### §5A Strategic Foundation
- [ ] ModelPool implementation
- [ ] SimDelta codec
- [ ] SimWorker bridge
- [ ] TurnEngine stepwise mode
- [ ] RulesModule API
- [ ] mass-battle-basic reference system
- [ ] ModelLayer with instancing/LOD/SpatialHash
- [ ] Armies tab
- [ ] Army Management Window (tree, roster, order editor)
- [ ] Faction projection
- [ ] Checkpoints

### M2 Acceptance Criteria
- [ ] 10,000 models, 2 players, full stepwise turn E2E passes
- [ ] All §9 performance budgets met:
  - Rendering: 10,000 Models visible at 1080p ≥ 50 FPS
  - 100,000 Models with LOD ≥ 30 FPS
  - Simulation: 10,000 Models with ~20,000 attacks ≤ 2 s
  - Pseudo-realtime tick for 10,000 Models ≤ 40 ms
  - Network: per-turn SimDelta ≤ 200 KB
  - SimSnapshot ≤ 1.5 MB
  - Memory: ≤ 200 bytes per Model

---

## Milestone 3 (M3) - Ecosystem + Strategic Depth

### §12 Ecosystem
- [ ] Package loader
- [ ] Sandbox RPC API
- [ ] Compendia
- [ ] Settings/keybindings
- [ ] i18n
- [ ] 3D dice
- [ ] Commit-reveal rolls

### §5A Strategic Depth
- [ ] Realtime mode
- [ ] TurnReport timeline animation
- [ ] Logistics panel & documents
- [ ] Hero attachment to Units
- [ ] Turn undo
- [ ] After-action replay
- [ ] Strategic↔tactical scene linking

---

## Milestone 4 (M4) - Resilience & Scale + Strategic Stress

### §6 Resilience
- [ ] Peer relay
- [ ] Assistant-GM failover
- [ ] Tiled maps
- [ ] Voice mesh ≤ 6 peers
- [ ] PWA install when hosted

### §5A Strategic Stress
- [ ] 100,000-model LOD stress testing
- [ ] Delta compression tuning
- [ ] report.detail paging
- [ ] Assistant-GM failover carries checkpoints
- [ ] Optional WASM build of hot RulesModule paths

### M4 Acceptance Criteria
- [ ] Peer relay functional
- [ ] Assistant-GM failover within 30s
- [ ] 100,000 models at ≥ 30 FPS with LOD
- [ ] Voice chat for up to 6 peers
- [ ] PWA installable from HTTPS
