/**
 * Core Type Definitions for VTT
 * 
 * This file contains all TypeScript type definitions for:
 * - §4 Data Model (Documents, Ops, Ownership)
 * - §4A Strategic Data Model (ModelPool, Orders, Units, Armies, Factions, Turns)
 * - §5A Simulation & Turn Model (SimDelta, SimSnapshot, TurnEngine)
 * - §6 Networking (Transport, SignalingAdapter, PeerSession)
 * - §12 RulesModule Interface
 * - §13 Message Protocol
 * - can() authorization function
 * - Core utilities (EventBus, Hooks)
 */

// ============================================================================
// Core Utility Types
// ============================================================================

export type EventCallback<T = unknown> = (data: T) => void | Promise<void>;

export interface HookOptions {
  permanent?: boolean;
}

export type HookCallback<T = unknown> = (...args: T[]) => void | Promise<void>;

export interface Hooks {
  on<K extends keyof HookEvents>(hook: K, callback: HookCallback<HookEvents[K]>, options?: HookOptions): void;
  off<K extends keyof HookEvents>(hook: K, callback: HookCallback<HookEvents[K]>): void;
  call<K extends keyof HookEvents>(hook: K, ...args: HookEvents[K][]): Promise<unknown[]>;
  callAll<K extends keyof HookEvents>(hook: K, ...args: HookEvents[K][]): void;
  once<K extends keyof HookEvents>(hook: K, callback: HookCallback<HookEvents[K]>): void;
}

export interface HookEvents {
  // Document hooks
  createDocument: [doc: Doc];
  updateDocument: [doc: Doc, diff: FlatDiff];
  deleteDocument: [doc: Doc];
  
  // Token hooks
  updateToken: [token: TokenDoc, diff: FlatDiff];
  preUpdateToken: [token: TokenDoc, diff: FlatDiff];
  
  // Combat hooks
  combatStart: [combat: Combat];
  combatEnd: [combat: Combat];
  combatTurn: [combat: Combat, turn: number];
  
  // Chat hooks
  chatMessage: [message: ChatMessage];
  preCreateChatMessage: [message: ChatMessage];
  
  // Canvas hooks
  canvasInit: [scene: Scene];
  canvasReady: [scene: Scene];
  canvasPan: [x: number, y: number, zoom: number];
  
  // Sync hooks
  preIntent: [intent: { txId: string; ops: Op[] }];
  postCommit: [envelope: OpEnvelope];
  opApplied: [op: Op, userId: UserId];
  
  // Sim hooks
  simStart: [turnId: string];
  simEnd: [report: TurnReport];
  
  // Asset hooks
  assetLoad: [assetId: string, url: string];
  assetError: [assetId: string, error: Error];
  
  // Connection hooks (for client/host sync)
  connected: [peerId: string];
  disconnected: [peerId: string];
  
  // Message hooks (for client/host sync)
  snapshot: [documents: Record<string, Doc[]>, lastSeq: number];
  ops: [envelopes: OpEnvelope[], fromHost: boolean];
  rejected: [txId: string, reason: string];
  ephemeral: [from: string, kind: string, data: unknown];
  roll: [formula: string, result: number, label?: string, speaker?: string];
  'sim.delta': [sceneId: string, fromVersion: number, toVersion: number, bytes: Uint8Array];
  'sim.snapshot': [sceneId: string, version: number, bytes: Uint8Array];
  'turn.phase': [turnId: string, phase: 'orders' | 'resolution' | 'report', deadline?: number, readyUsers?: string[]];
  'turn.report': [turnId: string, report: TurnReport];
  'asset.chunk': [assetId: string, chunk: Uint8Array, offset: number];
  clock: [offset: number];
  kick: [reason: string];
  ban: [reason: string];
}

// Index signature for dynamic event names - must be compatible with all hook types
export type AnyHookEvent = (...args: any[]) => void;

// ============================================================================
// §4 DATA MODEL - Documents and Ops
// ============================================================================

export type UserId = string;
export type DocId = string;
export type FactionId = string;
export type UnitId = string;
export type ArmyId = string;
export type SceneId = string;
export type WorldId = string;

export type OwnershipLevel = 0 | 1 | 2 | 3; // NONE | LIMITED | OBSERVER | OWNER
export type UserRole = 'GM' | 'ASSISTANT' | 'TRUSTED' | 'PLAYER';

export interface Ownership {
  default: OwnershipLevel;
  [userId: string]: OwnershipLevel;
}

export interface DocRef {
  coll: string;
  id: DocId;
  parent?: DocRef;
}

/** Base document interface - all documents extend this */
export interface Doc {
  _id: DocId;
  type: string;
  name: string;
  ownership: Ownership;
  flags: Record<string, unknown>;
  system: Record<string, unknown>;
}

// -----------------------------------------------------------------------------
// Document Types
// -----------------------------------------------------------------------------

export interface User extends Doc {
  type: 'User';
  system: {
    role: UserRole;
    character?: DocId;
    color?: string;
    avatar?: string;
    hotbar?: HotbarSlot[];
  };
}

export interface HotbarSlot {
  macroId?: DocId;
  keybind?: string;
}

export interface Folder extends Doc {
  type: 'Folder';
  system: {
    folderType: string; // collection this folder contains
    parent?: DocId;
    sort: number;
  };
}

export interface Scene extends Doc {
  type: 'Scene';
  system: {
    gridType: 'square' | 'hex' | 'gridless';
    gridOrientation?: 'vertical' | 'horizontal'; // for hex
    gridDistance: number;
    gridUnits: string;
    diagonals: '555' | '5105' | 'euclidean';
    backgroundColor?: string;
    backgroundImage?: string; // asset hash
    thumb?: string; // asset hash
    initial?: DocId; // initial view position
    tokens: TokenDoc[];
    walls: WallDoc[];
    lights: LightDoc[];
    sounds: SoundDoc[];
    tiles: TileDoc[];
    drawings: DrawingDoc[];
    templates: TemplateDoc[];
    notes: NoteDoc[];
    flags: {
      core?: {
        scale?: 'tactical' | 'strategic';
      };
    };
  };
}

export interface TokenDoc {
  _id: DocId;
  name: string;
  actorId?: DocId;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  width: number;
  height: number;
  texture?: string; // asset hash
  tint?: number; // ABGR integer
  alpha: number;
  hidden: boolean;
  disposition: 'friendly' | 'neutral' | 'hostile';
  vision: {
    enabled: boolean;
    range: number;
    angle: number;
    brightness: number;
    saturation: number;
    color?: number;
  };
  lights: LightSource[];
  flags: Record<string, unknown>;
  // Strategic attachment
  unitId?: UnitId;
  leaderOffset?: Vec2;
}

export interface LightSource {
  _id: string;
  x: number;
  y: number;
  dim: number;
  bright: number;
  angle: number;
  rotation: number;
  color?: number;
  alpha: number;
  config?: {
    animation?: {
      type: string;
      speed: number;
      intensity: number;
    };
  };
}

export interface WallDoc {
  _id: DocId;
  c: [number, number]; // coordinates [x0, y0]
  t: [number, number]; // coordinates [x1, y1]
  dir: number; // direction sense: 0=both, 1=positive, -1=negative
  door: null | 'door' | 'secret' | 'portal';
  ds: 'closed' | 'open' | 'locked';
  dt: 'manual' | 'normal' | 'secret';
  sense: {
    light: boolean;
    sound: boolean;
    sight: boolean;
    move: boolean;
  };
  flags: Record<string, unknown>;
}

export interface LightDoc {
  _id: DocId;
  x: number;
  y: number;
  z: number;
  dim: number;
  bright: number;
  angle: number;
  rotation: number;
  color?: number;
  alpha: number;
  tint: number;
  config: {
    animation?: {
      type: string;
      speed: number;
      intensity: number;
    };
    coloration?: string;
    luminance?: number;
  };
  flags: Record<string, unknown>;
}

export interface SoundDoc {
  _id: DocId;
  path: string; // asset hash or URL
  x?: number;
  y?: number;
  radius?: number;
  volume: number;
  loop: boolean;
  repeat: number;
  flags: Record<string, unknown>;
}

export interface TileDoc {
  _id: DocId;
  src: string; // asset hash or URL
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  alpha: number;
  tint?: number;
  occlusionMode: 'none' | 'fade' | 'mask' | 'occlude';
  occlusionAlpha: number;
  flags: Record<string, unknown>;
}

export interface DrawingDoc {
  _id: DocId;
  drawingType: 'r' | 'e' | 't' | 'p'; // rectangle, ellipse, text, polygon
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor: number;
  strokeAlpha: number;
  strokeWidth: number;
  fillColor: number;
  fillAlpha: number;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  points?: [number, number][]; // for polygons/freehand
  closed: boolean;
  flags: Record<string, unknown>;
}

export interface TemplateDoc {
  _id: DocId;
  templateType: 'circle' | 'cone' | 'rect' | 'ray';
  x: number;
  y: number;
  direction: number;
  angle?: number; // for cone
  distance: number;
  width?: number; // for rect/ray
  fillColor: number;
  fillAlpha: number;
  borderColor: number;
  borderAlpha: number;
  flags: Record<string, unknown>;
}

export interface NoteDoc {
  _id: DocId;
  entryId?: DocId; // journal entry
  x: number;
  y: number;
  fontSize: number;
  fontFamily: string;
  textColor: number;
  iconSize: number;
  iconTint: number;
  iconPath?: string;
  flags: Record<string, unknown>;
}

export interface Actor extends Doc {
  type: 'Actor';
  system: {
    actorType: string; // character, npc, creature, vehicle, etc.
    img?: string; // asset hash
    prototypeToken?: Partial<TokenDoc>;
    items: DocId[]; // embedded item ids
    effects: DocId[]; // embedded effect ids
  } & Record<string, unknown>;
}

export interface Item extends Doc {
  type: 'Item';
  system: {
    itemType: string; // weapon, armor, spell, feat, consumable, etc.
    img?: string;
    effects: DocId[];
  } & Record<string, unknown>;
}

export interface Effect extends Doc {
  type: 'Effect';
  system: {
    statusId?: string;
    origin?: DocRef;
    duration: {
      startTime?: number;
      rounds?: number;
      turns?: number;
      seconds?: number;
      expiry: 'turn' | 'round' | 'time';
    };
    changes: EffectChange[];
    flags: Record<string, unknown>;
  };
}

export interface EffectChange {
  key: string;
  mode: number; // 0=custom, 1=multiply, 2=add, 3=downgrade, 4=upgrade, 5=override
  value: string;
  priority?: number;
}

export interface JournalEntry extends Doc {
  type: 'JournalEntry';
  system: {
    pages: JournalPageDoc[];
    folder?: DocId;
  };
}

export interface JournalPageDoc {
  _id: DocId;
  title: string;
  type: 'text' | 'image';
  text?: {
    content: string; // markdown/html
    format: number; // 0=plain, 1=markdown, 2=html
  };
  image?: {
    url: string; // asset hash or URL
    caption?: string;
  };
  flags: Record<string, unknown>;
}

export interface RollTable extends Doc {
  type: 'RollTable';
  system: {
    description?: string;
    results: RollTableResultDoc[];
    replacement: boolean;
    displayRoll: boolean;
    formula: string;
  };
}

export interface RollTableResultDoc {
  _id: DocId;
  type: number; // 0=text, 1=doc, 2=compendium
  text?: string;
  img?: string;
  weight: number;
  range: [number, number];
  drawn: boolean;
  documentId?: DocId;
  documentCollection?: string;
  flags: Record<string, unknown>;
}

export interface Playlist extends Doc {
  type: 'Playlist';
  system: {
    description?: string;
    sounds: PlaylistSoundDoc[];
    mode: number; // 0=sequential, 1=shuffle, 2=simultaneous
    playbackOrder: number[];
    volume: number;
    folders: DocId[];
  };
}

export interface PlaylistSoundDoc {
  _id: DocId;
  name: string;
  path: string; // asset hash or URL
  volume: number;
  loop: boolean;
  sort: number;
  flags: Record<string, unknown>;
}

export interface Macro extends Doc {
  type: 'Macro';
  system: {
    type: 'script' | 'chat';
    author: UserId;
    command: string; // JavaScript code
    img?: string;
    scope: 'global' | 'local';
    group?: string;
  };
}

export interface Cards extends Doc {
  type: 'Cards';
  system: {
    type: string;
    description?: string;
    origin?: DocRef;
    suit?: string;
    value?: number | string;
    back?: string; // asset hash
    drawn: boolean;
    heldBy?: UserId;
  };
}

export interface Combat extends Doc {
  type: 'Combat';
  system: {
    sceneId?: SceneId;
    turn: number;
    round: number;
    combatants: CombatantDoc[];
    active: boolean;
    settings: {
      skipDefeated: boolean;
      resource: string;
    };
  };
}

export interface CombatantDoc {
  _id: DocId;
  actorId?: DocId;
  tokenId?: DocId;
  initiative: number | null;
  hidden: boolean;
  defeated: boolean;
  owner: boolean;
  visible: boolean;
  flags: Record<string, unknown>;
}

export interface ChatMessage extends Doc {
  type: 'ChatMessage';
  system: {
    user: UserId;
    content: string;
    type: number; // 0=other, 1=ooc, 2=emote, 3=whisper, 4=roll, 5=gmroll
    whisper: UserId[];
    blind: boolean;
    rolls?: SerializedRoll[];
    sound?: string; // asset hash or URL
    emote?: boolean;
    flavor?: string;
    timestamp: number;
  };
}

export interface Setting extends Doc {
  type: 'Setting';
  system: {
    key: string;
    value: unknown;
    scope: 'world' | 'client';
    group?: string;
    config?: boolean;
    default?: unknown;
  };
}

export interface Compendium extends Doc {
  type: 'Compendium';
  system: {
    metadata: {
      name: string;
      package: string;
      system: string;
      version: string;
    };
    documentType: string;
    label: string;
    path: string; // asset hash to pack file
    banner?: string;
    private: boolean;
  };
}

export interface AssetManifest extends Doc {
  type: 'AssetManifest';
  system: {
    assets: {
      [hash: string]: {
        name: string;
        mime: string;
        size: number;
        chunks?: number;
      };
    };
  };
}

// -----------------------------------------------------------------------------
// Strategic Documents (§4A)
// -----------------------------------------------------------------------------

export interface Faction extends Doc {
  type: 'Faction';
  system: {
    name: string;
    color: number; // ABGR integer
    allies: FactionId[];
    description?: string;
    emblem?: string; // asset hash
  };
}

export interface Army extends Doc {
  type: 'Army';
  system: {
    factionId: FactionId;
    commander: UserId[];
    name: string;
    supply: {
      food: number;
      ammo: number;
      gold: number;
      morale: number;
    };
    echelons: string[]; // system-defined hierarchy levels
    units: UnitDoc[]; // embedded
    logo?: string; // asset hash
  };
}

export interface UnitDoc {
  _id: UnitId;
  name: string;
  type: string; // system-defined unit type
  profile: UnitProfile;
  leaderTokenId?: DocId;
  formation: string;
  sceneId: SceneId;
  modelRange?: [number, number]; // [start, count] in ModelPool
  orders: OrderQueue;
  stats: {
    strength: number;
    morale: number;
    supply: number;
    fatigue: number;
    casualties: number;
  };
  echelon?: string;
  parentUnitId?: UnitId;
  flags: Record<string, unknown>;
}

export interface UnitProfile {
  type: string;
  movement: number;
  melee: number;
  ranged: number;
  defense: number;
  hp: number;
  hpMax: number;
  armor?: number;
  save?: number;
  special?: string[];
  modelCount?: number; // for multi-model units
  equipment?: Record<string, number>;
  // Mass-battle-basic extensions
  armorSave?: number;
  wardSave?: number;
  attackRange?: number;
  attackStrength?: number;
  attackSkill?: number;
  movementSpeed?: number;
}

export interface OrderQueue {
  pending: Order[];
  active?: Order;
  issuedBy: UserId;
  issuedTurn: number;
}

export type Order =
  | MoveOrder
  | AttackOrder
  | HoldOrder
  | FormationOrder
  | RetreatOrder
  | SupplyOrder
  | CustomOrder;

export interface MoveOrder {
  kind: 'move';
  path: Vec2[];
  pace: 'march' | 'run' | 'charge';
  facing?: number;
}

export interface AttackOrder {
  kind: 'attack';
  targetUnitId: UnitId;
  mode?: string;
}

export interface HoldOrder {
  kind: 'hold';
  stance: string;
}

export interface FormationOrder {
  kind: 'formation';
  formation: string;
}

export interface RetreatOrder {
  kind: 'retreat';
  toward: Vec2;
}

export interface SupplyOrder {
  kind: 'supply';
  action: string;
  targetId?: DocRef;
}

export interface CustomOrder {
  kind: 'custom';
  type: string;
  data: unknown;
}

export interface Turn extends Doc {
  type: 'Turn';
  system: {
    sceneId: SceneId | null;
    number: number;
    phase: TurnPhase;
    mode: 'stepwise' | 'realtime';
    seed: number;
    readyUsers: UserId[];
    startedAt?: number;
    checkpointRef?: string;
    reportRef?: string;
    deadline?: number;
  };
}

// Alias for document-based code
export type TurnDoc = Turn;

export interface LogisticsDepot extends Doc {
  type: 'LogisticsDepot';
  system: {
    armyId: ArmyId;
    location: Vec2;
    capacity: number;
    stored: {
      food: number;
      ammo: number;
      gold: number;
    };
  };
}

export interface LogisticsRoute extends Doc {
  type: 'LogisticsRoute';
  system: {
    armyId: ArmyId;
    from: DocRef;
    to: DocRef;
    status: 'active' | 'blocked' | 'exhausted';
    progress: number;
  };
}

// -----------------------------------------------------------------------------
// Ops (§4)
// -----------------------------------------------------------------------------

export type Op = CreateOp | UpdateOp | DeleteOp;

export interface CreateOp {
  kind: 'create';
  coll: string;
  parent?: DocRef;
  data: Doc;
}

export interface UpdateOp {
  kind: 'update';
  ref: DocRef;
  diff: FlatDiff;
}

export interface DeleteOp {
  kind: 'delete';
  ref: DocRef;
}

/** FlatDiff: dotted keys for nested paths, "-=key": null for deletion */
export interface FlatDiff {
  [key: string]: unknown;
}

export interface OpEnvelope {
  seq: number;
  ts: number;
  by: UserId;
  ops: Op[];
  txId: string;
}

// ============================================================================
// §4A STRATEGIC DATA MODEL - ModelPool
// ============================================================================

export interface Vec2 {
  x: number;
  y: number;
}

/** Columnar typed array storage for Models - owned by SimWorker */
export interface ModelPool {
  capacity: number;
  count: number;
  id: Uint32Array; // stable model id
  unitIdx: Uint32Array; // index into units table
  x: Float32Array;
  y: Float32Array;
  rot: Float32Array;
  hp: Float32Array;
  hpMax: Float32Array;
  status: Uint32Array; // bitflags: dead, routed, pinned, engaged, hidden, ...
  facing: Uint8Array;
  rank: Uint8Array;
  file: Uint8Array;
  sys: Record<string, Float32Array | Int32Array | Uint8Array>; // RulesModule-declared columns
  free: Uint32Array; // free-list for dead/removed models
}

export enum ModelStatusFlags {
  NONE = 0,
  DEAD = 1 << 0,
  ROUTED = 1 << 1,
  PINNED = 1 << 2,
  ENGAGED = 1 << 3,
  HIDDEN = 1 << 4,
  SUPPLY_EXHAUSTED = 1 << 5,
}

// ============================================================================
// §5A SIMULATION & TURN MODEL
// ============================================================================

/** Binary SimDelta frame - compressed, per-column changed-index runs */
export interface SimDelta {
  sceneId: SceneId;
  fromVersion: number;
  toVersion: number;
  bytes: Uint8Array; // msgpack-framed header + RLE of changed indices + values
}

// Alias for protocol consistency
export type SimDeltaFrame = SimDelta;

/** Full snapshot of ModelPool state */
export interface SimSnapshot {
  sceneId: SceneId;
  version: number;
  bytes: Uint8Array; // compressed full column data
}

// Alias for protocol consistency
export type SimSnapshotFrame = SimSnapshot;

export interface TurnReport {
  turnId: DocId;
  turnNumber: number;
  phase: 'orders' | 'resolution' | 'report';
  subPhases: SubPhaseReport[];
  summary: {
    totalAttacks: number;
    hits: number;
    casualties: number;
    savesFailed: number;
    unitsRouted: number;
  };
  events: SimEvent[];
}

export interface SubPhaseReport {
  name: string;
  events: SimEvent[];
  duration: number; // ms
}

export interface SimEvent {
  type: string;
  unitId?: UnitId;
  modelIds?: number[];
  targetUnitId?: UnitId;
  position?: Vec2;
  damage?: number;
  result?: string;
  dice?: SerializedRoll;
  timestamp: number;
}

export interface Checkpoint {
  sceneId: SceneId;
  turnNumber: number;
  pool: ArrayBuffer; // compressed ModelPool binary
  unitStats: Record<UnitId, UnitDoc['stats']>;
  seed: number;
  rulesVersion: string;
  hash: string; // sha256 of pool for determinism verification
}

export type TurnPhase = 'orders' | 'resolution' | 'report';

export interface TurnEngineState {
  currentTurn: DocId | null;
  phase: TurnPhase;
  mode: 'stepwise' | 'realtime';
  tickRate: number; // Hz for realtime
  paused: boolean;
  readyUsers: Set<UserId>;
  deadline?: number;
  lastCheckpoint?: Checkpoint;
}

// ============================================================================
// §6 NETWORKING
// ============================================================================

export type PeerId = string;

export type ChannelName = 'ops' | 'ephemeral' | 'assets' | 'sim';

// Transport interface is defined in src/net/transport.ts
export type { Transport, TransportStats, ChannelKind } from '../net/transport.js';

export interface SignalMsg {
  type: 'offer' | 'answer' | 'ice';
  from: PeerId;
  to: PeerId;
  data: RTCSessionDescriptionInit | RTCIceCandidateInit;
  roomId: string;
}

export interface SignalingAdapter {
  open(roomId: string, key: CryptoKey): Promise<void>;
  send(to: PeerId, msg: SignalMsg): Promise<void>;
  onMessage(cb: (from: PeerId, msg: SignalMsg) => void): void;
  close(): void;
}

export interface PeerSession {
  peerId: PeerId;
  connected: boolean;
  channels: Map<ChannelName, RTCDataChannel>;
  send(channel: ChannelName, bytes: Uint8Array): void;
  close(): void;
  stats(): PeerStats;
}

export interface PeerStats {
  iceConnectionState: RTCIceConnectionState;
  dataChannels: number;
  bufferedAmount: number;
}

export interface InMemoryTransportOptions {
  hostSend: (channel: ChannelName, bytes: Uint8Array) => void;
  clientSend: (channel: ChannelName, bytes: Uint8Array) => void;
}

// ============================================================================
// §12 RULESMODULE INTERFACE
// ============================================================================

export interface RulesSchema {
  modelColumns: Record<string, 'float32' | 'int32' | 'uint8'>;
  unitTypes: Record<string, UnitProfile>;
  orderTypes: string[];
  subPhases: string[];
  logistics: {
    documentTypes: Record<string, unknown>;
    schemas: Record<string, unknown>;
  };
}

export interface RulesContext {
  scene: {
    gridType: 'square' | 'hex' | 'gridless';
    gridDistance: number;
    gridUnits: string;
    walls: TypedWallArray;
  };
  factions: FactionView[];
  armies: ArmyView[];
  units: UnitView[];
  leaderData: Record<UnitId, ActorView>;
  worldSettings: Record<string, unknown>;
  turnNumber: number;
  seed: number;
}

export interface TypedWallArray {
  segments: Float32Array; // [x0, y0, x1, y1] per wall
  sense: Uint8Array; // bitflags per wall
  doors: Uint8Array; // door state per wall
}

export interface FactionView {
  id: FactionId;
  name: string;
  color: number;
  allies: FactionId[];
}

export interface ArmyView {
  id: ArmyId;
  factionId: FactionId;
  name: string;
  units: UnitId[];
  supply: {
    food: number;
    ammo: number;
    gold: number;
    morale: number;
  };
}

export interface UnitView {
  id: UnitId;
  armyId: ArmyId;
  name: string;
  type: string;
  profile: UnitProfile;
  stats: {
    strength: number;
    morale: number;
    supply: number;
    fatigue: number;
    casualties: number;
  };
  orders: OrderQueue;
  formation: string;
  sceneId: SceneId;
  leaderActorId?: DocId;
}

export interface ActorView {
  id: DocId;
  name: string;
  type: string;
  system: Record<string, unknown>;
}

export type Ok = { ok: true };
export type Err = { ok: false; reason: string };

export interface SimEventEmitter {
  (event: SimEvent): void;
}

export interface Forecast {
  attrition: {
    food: number;
    ammo: number;
    casualties: number;
  };
  moraleChange: number;
  supplyStatus: 'adequate' | 'strained' | 'critical';
}

export interface RulesModule {
  schema: RulesSchema;
  validateOrder(ctx: RulesContext, unit: UnitView, order: Order): Ok | Err;
  resolveTurn(
    ctx: RulesContext,
    pool: ModelPool,
    units: UnitView[],
    orders: Map<UnitId, OrderQueue>,
    rng: PRNG,
    emit: SimEventEmitter
  ): void;
  tick?(
    ctx: RulesContext,
    pool: ModelPool,
    units: UnitView[],
    orders: Map<UnitId, OrderQueue>,
    rng: PRNG,
    emit: SimEventEmitter,
    dtSeconds: number
  ): void;
  detection(ctx: RulesContext, unit: UnitView): number; // radius in grid units
  forecast?(ctx: RulesContext, army: ArmyView): Forecast;
  migrate?(pool: ModelPool, fromVersion: string): ModelPool;
}

export interface PRNG {
  next(): number; // returns [0, 1)
  nextInt(min: number, max: number): number;
  nextSeed(): number;
}

// ============================================================================
// §13 MESSAGE PROTOCOL
// ============================================================================

export type ClientToHostMessage =
  | HelloMessage
  | IntentMessage
  | RollMessage
  | EphemeralMessage
  | AssetGetMessage
  | FogPutMessage
  | RelayOfferMessage
  | TurnReadyMessage
  | SimControlMessage
  | ReportDetailMessage
  | SimSnapshotGetMessage;

export type HostToClientMessage =
  | WelcomeMessage
  | SnapshotMessage
  | OpsMessage
  | RejectedMessage
  | EphemeralHostMessage
  | AssetChunkMessage
  | ClockMessage
  | KickMessage
  | BanMessage
  | SimDeltaMessage
  | SimSnapshotMessage
  | TurnPhaseMessage
  | TurnReportMessage
  | ReportDetailPageMessage
  | RelayFrameMessage;

// Client → Host
export interface HelloMessage {
  type: 'hello';
  pubkey: string;
  displayName: string;
  sig: Uint8Array;
}

export interface IntentMessage {
  type: 'intent';
  txId: string;
  ops: Op[];
}

export interface RollMessage {
  type: 'roll';
  formula: string;
  rollData?: Record<string, unknown>;
  mode?: 'normal' | 'commit-reveal';
  commitHash?: string;
}

export interface EphemeralMessage {
  type: 'ephemeral';
  kind: 'cursor' | 'ping' | 'drag' | 'ruler' | 'typing';
  data: unknown;
  sceneId?: SceneId;
  from?: UserId;
}

// For host-to-client ephemeral, sceneId is required
export interface EphemeralHostMessage extends EphemeralMessage {
  sceneId: SceneId;
  from: UserId;
}

export interface AssetGetMessage {
  type: 'asset.get';
  hash: string;
  offset?: number;
  priority?: number;
}

export interface FogPutMessage {
  type: 'fog.put';
  sceneId: SceneId;
  data: Uint8Array; // PNG blob
}

export interface RelayOfferMessage {
  type: 'relay.offer';
  targetPeerId: PeerId;
  offer: RTCSessionDescriptionInit;
}

export interface TurnReadyMessage {
  type: 'turn.ready';
  turnId: DocId;
  ready: boolean;
}

export interface SimControlMessage {
  type: 'sim.control';
  action: 'pause' | 'resume' | 'rate' | 'advance' | 'next' | 'undoTurn' | 'mode';
  rate?: number;
  mode?: 'stepwise' | 'realtime';
}

export interface ReportDetailMessage {
  type: 'report.detail';
  turnId: DocId;
  unitId?: UnitId;
  page: number;
}

export interface SimSnapshotGetMessage {
  type: 'sim.snapshot.get';
  sceneId: SceneId;
}

// Host → Client
export interface WelcomeMessage {
  type: 'welcome';
  userId: UserId;
  role: UserRole;
  worldId: WorldId;
}

export interface SnapshotMessage {
  type: 'snapshot';
  world: Partial<World>;
  seq: number;
  assetManifest?: AssetManifest['system']['assets'];
}

export interface OpsMessage {
  type: 'ops';
  envelopes: OpEnvelope[];
}

export interface RejectedMessage {
  type: 'rejected';
  txId: string;
  reason: string;
}

export interface AssetChunkMessage {
  type: 'asset.chunk';
  hash: string;
  offset: number;
  chunk: Uint8Array;
  more: boolean;
}

export interface ClockMessage {
  type: 'clock';
  hostTime: number;
  seq: number;
}

export interface KickMessage {
  type: 'kick';
  reason: string;
}

export interface BanMessage {
  type: 'ban';
  reason: string;
}

export interface SimDeltaMessage {
  type: 'sim.delta';
  sceneId: SceneId;
  from: number;
  to: number;
  bytes: Uint8Array;
}

export interface SimSnapshotMessage {
  type: 'sim.snapshot';
  sceneId: SceneId;
  version: number;
  bytes: Uint8Array;
}

export interface TurnPhaseMessage {
  type: 'turn.phase';
  turnId: DocId;
  phase: 'orders' | 'resolution' | 'report';
  deadline?: number;
  readyUsers: UserId[];
}

export interface TurnReportMessage {
  type: 'turn.report';
  turnId: DocId;
  report: TurnReport;
}

export interface ReportDetailPageMessage {
  type: 'report.detail.page';
  turnId: DocId;
  page: number;
  events: SimEvent[];
  hasMore: boolean;
}

// Internal messages
export interface HeartbeatMessage {
  type: 'heartbeat';
  ts: number;
}

export interface PingMessage {
  type: 'ping';
  ts: number;
}

export interface PongMessage {
  type: 'pong';
  ts: number;
  originTs: number;
}

export interface RelayFrameMessage {
  type: 'relay.frame';
  originalFrom: PeerId;
  originalTo: PeerId;
  channel: ChannelName;
  bytes: Uint8Array;
}

// ============================================================================
// Authorization - can() function
// ============================================================================

export type Action =
  | 'read'
  | 'update'
  | 'create'
  | 'delete'
  | 'order'
  | 'observe';

export interface CanContext {
  user: User;
  action: Action;
  doc: Doc | null;
  coll?: string;
  data?: Partial<Doc>;
}

/**
 * Pure authorization function shared by host (enforcement) and client (UI gating).
 * Implements Foundry's default ownership rules.
 */
export type CanFunction = (ctx: CanContext) => boolean;

// ============================================================================
// Utility Types
// ============================================================================

export interface SerializedRoll {
  formula: string;
  total: number;
  results: RollResult[];
  modifiers?: string[];
}

export interface RollResult {
  die: string; // e.g., "d20"
  result: number;
  kept: boolean;
  exploded?: boolean;
  rerolled?: boolean;
}

export interface World {
  _id: WorldId;
  name: string;
  system: string;
  version: string;
  users: User[];
  folders: Folder[];
  scenes: Scene[];
  actors: Actor[];
  items: Item[];
  journals: JournalEntry[];
  rollTables: RollTable[];
  playlists: Playlist[];
  macros: Macro[];
  cards: Cards[];
  combats: Combat[];
  messages: ChatMessage[];
  settings: Setting[];
  compendia: Compendium[];
  assetManifest: AssetManifest;
  // Strategic
  factions: Faction[];
  armies: Army[];
  turns: Turn[];
  logistics: (LogisticsDepot | LogisticsRoute)[];
}

export interface AppError extends Error {
  code: string;
  details?: unknown;
}

export type Result<T, E = AppError> = { ok: true; value: T } | { ok: false; error: E };
