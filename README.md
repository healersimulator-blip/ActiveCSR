# VTT Serverless

A serverless, browser-only Virtual Tabletop with strategic-scale battles.

## Overview

VTT Serverless is a peer-to-peer virtual tabletop application that runs entirely in the browser. The GM's tab acts as the authoritative host, persister, and relay. Players join via link/code without accounts.

**Key Features:**
- Single deployable index.html (all JS/CSS/assets inlined)
- No dedicated server required
- Foundry VTT-class features (scenes, tokens, walls/lighting/fog, actors/items, journals, chat, dice, combat, etc.)
- Strategic-scale battles with thousands of models
- Survive tab crashes/reconnects via continuous persistence

## Tech Stack

- **TypeScript** - Strict mode, no `any` outside adapter boundaries
- **Svelte** - UI layer
- **PixiJS v8** - Canvas rendering
- **WebRTC** - Peer-to-peer networking
- **IndexedDB + OPFS** - Host-side persistence
- **MessagePack** - Binary encoding
- **xoshiro128\*\*** - Deterministic PRNG for simulation

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm 9+

### Installation

```bash
pnpm install
```

### Development

```bash
pnpm dev
```

### Build

```bash
pnpm build
```

Output: `dist/index.html` (single file, ≤ 6 MB raw)

### Test

```bash
pnpm test          # Unit tests
pnpm test:e2e      # E2E tests with Playwright
```

### Type Check

```bash
pnpm typecheck
```

### Lint & Format

```bash
pnpm lint
pnpm format
```

### Size Check

```bash
pnpm size
```

Verifies dist/index.html is under 6 MB.

## Browser Support

- Chromium ≥ 110
- Firefox ≥ 115
- Safari ≥ 16.4

## Running from file://

The built `dist/index.html` can be opened directly from the filesystem:

```bash
open dist/index.html
```

Note: Some features may have limitations when running from file:// due to browser security restrictions. For full functionality, serve via HTTPS.

## Architecture

See the full specification in the project documentation. Key sections:

- §3 Layers - UI → Canvas → Domain → Sync → Network → Storage
- §4 Data Model - Documents, Ops, Ownership
- §4A Strategic Data Model - Factions, Armies, Units, ModelPool
- §5 Sync Model - Authoritative host with optimistic UI
- §6 Networking - WebRTC, Signaling adapters
- §13 Message Protocol - All message types

## Milestones

### M1 - MVP
- Core document system
- Basic networking (InMemoryTransport, WebRTC, Manual/Nostr signaling)
- Token movement and ownership
- Chat with dice rolls
- Asset streaming
- Export/import world.zip

### M2 - Tabletop Parity + Strategic Foundation
- Walls, lights, vision, fog
- Combat tracker
- ModelPool and SimWorker
- Stepwise turn resolution
- Army Management Window

### M3 - Ecosystem + Strategic Depth
- Package loader (systems/modules)
- Realtime simulation mode
- Logistics
- Hero attachment to units

### M4 - Resilience & Scale
- Peer relay
- Assistant-GM failover
- 100,000 model stress testing

## Documentation

- [PLAN.md](./PLAN.md) - Implementation plan by milestone
- [PROTOCOL.md](./PROTOCOL.md) - Message protocol definitions
- [DECISIONS.md](./DECISIONS.md) - Design decisions log
- [DEVIATIONS.md](./DEVIATIONS.md) - Deviations from spec
- [ROADMAP.md](./ROADMAP.md) - Deferred features

## License

MIT
