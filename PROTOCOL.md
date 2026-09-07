# VTT Serverless - Message Protocol

This document defines all message types exchanged between clients and the host.
All messages are encoded with MessagePack and prefixed with a 1-byte message-type identifier.

## Client → Host Messages

### hello
Client initiates connection with identity proof.
```typescript
interface Hello {
  type: "hello";
  pubkey: Uint8Array;  // Ed25519 public key (userId)
  displayName: string;
  sig: Uint8Array;     // Signature over {pubkey, displayName, ts}
  ts: number;
}
```

### intent
Client requests state mutation (optimistic).
```typescript
interface Intent {
  type: "intent";
  txId: string;
  ops: Op[];
}
```

### roll
Client requests dice roll resolution.
```typescript
interface Roll {
  type: "roll";
  formula: string;
  data?: Record<string, unknown>;
  mode?: "normal" | "commit-reveal";
  commitHash?: string;  // For commit-reveal mode
}
```

### ephemeral
Unreliable transient state (cursors, pings, drags).
```typescript
interface Ephemeral {
  type: "ephemeral";
  kind: "cursor" | "ping" | "drag" | "ruler" | "typing";
  data: unknown;
  sceneId?: string;
}
```

### asset.get
Client requests asset by hash.
```typescript
interface AssetGet {
  type: "asset.get";
  assetId: string;  // sha256 hash
  priority: "high" | "normal" | "low";
  offset?: number;  // For resume
}
```

### fog.put
Client sends explored fog update.
```typescript
interface FogPut {
  type: "fog.put";
  sceneId: string;
  data: Uint8Array;  // PNG blob
}
```

### relay.offer
Client offers to relay for another peer.
```typescript
interface RelayOffer {
  type: "relay.offer";
  targetPeerId: string;
  iceCandidates: RTCIceCandidateInit[];
}
```

### turn.ready
Player marks readiness for turn advancement.
```typescript
interface TurnReady {
  type: "turn.ready";
  turnId: string;
  ready: boolean;
}
```

### sim.control
GM controls simulation (pause/resume/advance/etc.).
```typescript
interface SimControl {
  type: "sim.control";
  action: "pause" | "resume" | "advance" | "next" | "undoTurn" | "mode";
  mode?: "stepwise" | "realtime";
  rate?: number;  // Hz for realtime
  deadline?: number;  // Timestamp for orders deadline
}
```

### report.detail
Request detailed turn report page.
```typescript
interface ReportDetail {
  type: "report.detail";
  turnId: string;
  unitId?: string;
  page: number;
}
```

### sim.snapshot.get
Client requests full simulation snapshot.
```typescript
interface SimSnapshotGet {
  type: "sim.snapshot.get";
  sceneId: string;
  version?: number;  // Optional: request specific version
}
```

---

## Host → Client Messages

### welcome
Host accepts client connection.
```typescript
interface Welcome {
  type: "welcome";
  userId: string;
  role: "GM" | "ASSISTANT" | "TRUSTED" | "PLAYER";
  worldId: string;
  users: User[];
}
```

### snapshot
Full world state snapshot.
```typescript
interface Snapshot {
  type: "snapshot";
  seq: number;
  documents: DocumentCollection;
  assetManifest: AssetManifest;
  turns?: Turn[];
  factions?: Faction[];
  armies?: Army[];
}
```

### ops
Batch of operations to apply.
```typescript
interface Ops {
  type: "ops";
  envelopes: OpEnvelope[];
}
```

### rejected
Intent was rejected.
```typescript
interface Rejected {
  type: "rejected";
  txId: string;
  reason: string;
}
```

### ephemeral
Relayed ephemeral from another peer.
```typescript
interface Ephemeral {
  type: "ephemeral";
  from: string;
  kind: "cursor" | "ping" | "drag" | "ruler" | "typing";
  data: unknown;
  sceneId?: string;
}
```

### asset.chunk
Asset data chunk.
```typescript
interface AssetChunk {
  type: "asset.chunk";
  assetId: string;
  offset: number;
  bytes: Uint8Array;
  total: number;
  last: boolean;
}
```

### clock
Clock sync message.
```typescript
interface Clock {
  type: "clock";
  hostTime: number;
  receivedAt: number;
}
```

### kick
Remove client from session.
```typescript
interface Kick {
  type: "kick";
  reason: string;
}
```

### ban
Permanently ban client.
```typescript
interface Ban {
  type: "ban";
  pubkey: Uint8Array;
  reason: string;
}
```

### sim.delta
Simulation delta (binary compressed).
```typescript
interface SimDelta {
  type: "sim.delta";
  sceneId: string;
  from: number;
  to: number;
  bytes: Uint8Array;  // msgpack-framed header + per-column changed-index runs + values
}
```

### sim.snapshot
Full simulation snapshot (binary compressed).
```typescript
interface SimSnapshot {
  type: "sim.snapshot";
  sceneId: string;
  version: number;
  bytes: Uint8Array;  // All columns compressed
}
```

### turn.phase
Turn phase change notification.
```typescript
interface TurnPhase {
  type: "turn.phase";
  turnId: string;
  phase: "orders" | "resolution" | "report";
  deadline?: number;
  readyUsers: string[];
}
```

### turn.report
Turn resolution report.
```typescript
interface TurnReport {
  type: "turn.report";
  turnId: string;
  report: ProjectedTurnReport;  // Filtered per faction
}
```

### report.detail.page
Detailed turn report page.
```typescript
interface ReportDetailPage {
  type: "report.detail.page";
  turnId: string;
  page: number;
  totalPages: number;
  events: SimEvent[];
}
```

---

## Internal Messages

### heartbeat
Connection keepalive.
```typescript
interface Heartbeat {
  type: "heartbeat";
  ts: number;
}
```

### ping/pong
Clock synchronization.
```typescript
interface Ping {
  type: "ping";
  ts: number;
}

interface Pong {
  type: "pong";
  ts: number;
  originTs: number;
}
```

### relay.frame
Relayed frame between peers.
```typescript
interface RelayFrame {
  type: "relay.frame";
  from: string;
  to: string;
  encryptedPayload: Uint8Array;
}
```

---

## Supporting Types

### Op
```typescript
type Op =
  | { kind: "create"; coll: string; parent?: DocRef; data: Doc }
  | { kind: "update"; ref: DocRef; diff: FlatDiff }
  | { kind: "delete"; ref: DocRef };
```

### OpEnvelope
```typescript
interface OpEnvelope {
  seq: number;
  ts: number;
  by: string;  // UserId
  ops: Op[];
  txId: string;
}
```

### DocRef
```typescript
interface DocRef {
  coll: string;
  id: string;
  parent?: DocRef;
}
```

### FlatDiff
```typescript
// Dotted keys for nested updates; "-=key": null deletes
type FlatDiff = Record<string, unknown>;
```

### DocumentCollection
```typescript
interface DocumentCollection {
  users: User[];
  folders: Folder[];
  scenes: Scene[];
  actors: Actor[];
  items: Item[];
  journals: Journal[];
  rollTables: RollTable[];
  playlists: Playlist[];
  macros: Macro[];
  cards: Card[];
  combats: Combat[];
  messages: Message[];
  settings: Setting[];
  compendia: Compendium[];
  assetManifest: AssetManifest;
  factions?: Faction[];
  armies?: Army[];
  turns?: Turn[];
}
```

### AssetManifest
```typescript
interface AssetManifest {
  [hash: string]: {
    name: string;
    mime: string;
    size: number;
    chunks?: number;
  };
}
```
