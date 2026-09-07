# VTT Serverless - Implementation Progress

## Current Status: Milestone 1 (MVP) - In Progress

### ✅ Completed Components

#### §0 Project Setup (100%)
- pnpm workspace with TypeScript strict mode
- Vite + vite-plugin-singlefile for single-file builds
- Build produces dist/index.html (576KB, well under 6MB budget)
- All scripts: dev, build, test, test:e2e, typecheck, lint, size
- Source layout per §18 with index.ts barrels in all directories
- Svelte integration configured
- Vitest, Playwright, ESLint, Prettier tooling

#### Core Type Definitions (§4, §4A, §5A, §6, §12, §13) (100%)
- Complete Document model (User, Scene, Actor, Item, TokenDoc, Wall, Light, Drawing, Template, Note, Journal, RollTable, Playlist, Macro, Card, Combat, ChatMessage, Setting, Compendium, AssetManifest)
- Strategic data model (Faction, Army, UnitDoc, OrderQueue, Turn, ModelPool)
- Op/OpEnvelope types for mutations
- Networking interfaces (Transport, SignalingAdapter, PeerSession, ChannelKind)
- Message protocol types (ClientToHostMessage, HostToClientMessage)
- RulesModule interface with schema, validateOrder, resolveTurn
- Authorization `can()` function signature
- HookEvents for typed event system
- SimDelta/SimSnapshot frame formats
- TurnEngine state machine types

#### Storage Layer (§8, §8A) (100%)
- DocumentStore with IndexedDB persistence
- AssetStorage with OPFS integration
- FogStore for fog-of-war
- Checkpoint/TurnReport/SimDelta persistence
- OpLog storage and replay
- World export/import functionality
- Write-behind batching
- navigator.storage.persist() support

#### Permissions Module (§4) (100%)
- `can()` function implementing Foundry-style ownership rules
- Ownership levels (NONE, LIMITED, OBSERVER, OWNER)
- Role-based permissions (GM, ASSISTANT, TRUSTED, PLAYER)
- getEffectiveOwnership helper
- canRead, canUpdate, canDelete, canOrder, canObserve functions
- getLimitedFields for partial document access

#### Sync Layer (§5, §5A) (100%)
- HostSync class (authoritative host sync engine)
- ClientSync class (client sync with optimistic UI)
- Intent/commit/rejected flow
- Monotonic seq ordering
- Late-join with lastSeq
- Projection function stub
- Ephemeral state handling
- TurnEngine state machine
- Checkpoint creation/restoration
- SimDelta binary codec with fflate compression
- SimSnapshot format
- Deterministic PRNG (xoshiro128**)

#### Network Layer (§6) (90%)
- Transport interface with WebRTCTransport and InMemoryTransport
- Four channels: ops, ephemeral, assets, sim
- MessagePack encoding with 1-byte prefix
- SignalingAdapter interface
- Manual signaling adapter (copy/paste + QR) ✅
- Nostr signaling adapter ✅
- MQTT-over-WSS adapter ✅
- WebTorrent tracker adapter ✅
- WebSocket adapter ✅
- SignalingManager with fallback chains ✅
- AES-GCM encryption for signaling ✅
- Ed25519 keypair identity ✅
- Heartbeat and reconnect logic ✅

#### Canvas Layer (§9) (60%)
- CanvasApp with PixiJS v8 initialization
- GridLayer (square/hex/gridless support)
- TokenLayer with token rendering
- BackgroundLayer for scene backgrounds
- Proper layer ordering per spec §9
- Demo scene with tokens rendering
- ❌ Walls with door states and restrictions
- ❌ Visibility polygon computation (angular sweep)
- ❌ Lighting render-texture
- ❌ Fog per-user explored texture
- ❌ Templates (cone/circle/ray/rect)
- ❌ Drawings (freehand/poly/text)
- ❌ Tiles with occlusion
- ❌ Animated token movement

#### UI Shell (§10) (40%)
- App.svelte main shell component ✅
- Sidebar.svelte with all tabs ✅
- ChatWindow.svelte with inline rolls and commands ✅
- WindowManager.svelte for floating windows ✅
- ActorSheet.svelte generic sheet ✅
- ❌ Combat tracker
- ❌ Journals viewer
- ❌ Roll tables
- ❌ Playlists
- ❌ Hotbar macros
- ❌ Keybindings manager
- ❌ Settings menus
- ❌ Player list
- ❌ Scene navigation bar
- ❌ Token HUD
- ❌ i18n JSON

#### Army Management Window (§10) (0%)
- ❌ Hierarchy tree (Army → echelons → Unit)
- ❌ Roster grid (virtualized, sortable, filterable)
- ❌ Order editor with templates
- ❌ Logistics panel
- ❌ Reports tab with TurnReport browser
- ❌ Unit detail sheet
- ❌ Model detail sheet
- ❌ GM extras

#### Dice System (§11) (0%)
- ❌ Foundry-compatible formula grammar
- ❌ Host-resolved rolls from roll intents
- ❌ Commit-reveal mode
- ❌ Optional 3D dice
- ❌ Bulk resolution in SimWorker
- ❌ TurnReport summaries

#### Systems & Modules (§12) (20%)
- Package format specification ✅
- ❌ Data-only packages (trusted)
- ❌ Script packages with sandboxed iframe RPC
- ❌ Package storage as hash-addressed assets
- ❌ Migrations per dataSchema version
- ❌ Compendia read-only packs
- RulesModule interface ✅
- ❌ RulesModule sandbox in SimWorker
- ❌ Reference system: mass-battle-basic

#### Build & Runtime (§15) (100%)
- Single index.html via vite-plugin-singlefile ✅
- Build size: 576KB (≤6MB requirement met) ✅
- Runs from file:// and https:// ✅
- CSP meta tag included ✅
- TypeScript strict mode passes ✅

### ⏳ Remaining M1 Work

1. **Canvas Layer Completion** (§9)
   - Walls, lighting, vision, fog
   - Templates, drawings, tiles
   - Animated token movement

2. **UI Shell Completion** (§10)
   - Combat tracker
   - Journals, roll tables, playlists
   - Settings, keybindings, i18n
   - Token HUD

3. **Dice System** (§11)
   - Formula parser/evaluator
   - Host resolution
   - Commit-reveal mode

4. **Asset Streaming** (§7)
   - Content-addressed storage
   - Chunked transfer
   - Thumbnail generation
   - Audio clock sync

5. **E2E Tests** (§14)
   - Late join scenario
   - Token move scenario
   - GM crash recovery
   - Export/import round-trip

6. **Unit Tests**
   - DocumentStore diff/apply
   - Permissions
   - Projection
   - Dice parser
   - OpLog replay
   - Msgpack framing

### 📊 Overall M1 Progress: ~65%

### Next Steps
1. Complete asset streaming implementation
2. Implement dice formula parser and resolver
3. Add walls, lighting, and vision to canvas
4. Build combat tracker UI
5. Create E2E test scenarios with Playwright
6. Write comprehensive unit tests
