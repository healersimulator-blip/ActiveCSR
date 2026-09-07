import type { TurnState, TurnPhase, Checkpoint, OrderQueue, UnitId, SimDeltaFrame, TurnReport } from './types.js';
import { SimWorkerBridge } from './sim-worker-bridge.js';

/**
 * TurnEngine - State machine driving turn phases (orders → resolution → report).
 * 
 * Responsibilities:
 * - Manages TurnState lifecycle
 * - Collects ready users during orders phase
 * - Freezes orders and creates checkpoint on advance
 * - Coordinates with SimWorker for resolution
 * - Broadcasts phase changes and reports
 */
export class TurnEngine {
  private state: TurnState;
  private simWorker: SimWorkerBridge;
  private onPhaseChange?: (phase: TurnPhase) => void;
  private onTurnComplete?: (report: TurnReport) => void;

  constructor(sceneId: string | null, simWorker: SimWorkerBridge) {
    this.simWorker = simWorker;
    this.state = {
      turnId: crypto.randomUUID(),
      turnNumber: 0,
      phase: 'orders',
      mode: 'stepwise',
      sceneId,
      seed: Math.floor(Math.random() * 0xFFFFFFFF),
      readyUsers: new Set(),
      startedAt: null,
      checkpointRef: null,
      reportRef: null,
      deadline: null,
      tickRate: 5, // Hz for realtime
      paused: false
    };
  }

  /**
   * Set callback for phase changes.
   */
  setPhaseChangeHandler(cb: (phase: TurnPhase) => void): void {
    this.onPhaseChange = cb;
  }

  /**
   * Set callback for turn completion.
   */
  setTurnCompleteHandler(cb: (report: TurnReport) => void): void {
    this.onTurnComplete = cb;
  }

  /**
   * Get current turn state.
   */
  getState(): TurnState {
    return { ...this.state };
  }

  /**
   * Mark a user as ready for turn advance.
   */
  setReady(userId: UserId, ready: boolean): void {
    if (ready) {
      this.state.readyUsers.add(userId);
    } else {
      this.state.readyUsers.delete(userId);
    }
  }

  /**
   * Configure turn settings (mode, rate, deadline).
   */
  configure(settings: Partial<Pick<TurnState, 'mode' | 'tickRate' | 'deadline'>>): void {
    if (settings.mode !== undefined) this.state.mode = settings.mode;
    if (settings.tickRate !== undefined) this.state.tickRate = settings.tickRate;
    if (settings.deadline !== undefined) this.state.deadline = settings.deadline;
  }

  /**
   * Advance turn: freeze orders, create checkpoint, run simulation.
   */
  async advance(checkpoint: Checkpoint, orders: Map<UnitId, OrderQueue>): Promise<void> {
    if (this.state.phase !== 'orders') {
      throw new Error('Cannot advance: not in orders phase');
    }

    // Transition to resolution
    this.state.phase = 'resolution';
    this.state.startedAt = Date.now();
    if (this.onPhaseChange) this.onPhaseChange('resolution');

    try {
      // Run simulation via SimWorker
      const result = await this.simWorker.runTurn({
        checkpoint,
        orders,
        seed: this.state.seed,
        rulesVersion: '1.0.0'
      });

      // Store results
      this.state.checkpointRef = result.checkpoint.poolHash;
      
      // Transition to report phase
      this.state.phase = 'report';
      if (this.onTurnComplete) this.onTurnComplete(result.report);
      if (this.onPhaseChange) this.onPhaseChange('report');

    } catch (error) {
      console.error('Turn resolution failed:', error);
      // Revert to orders phase on error
      this.state.phase = 'orders';
      if (this.onPhaseChange) this.onPhaseChange('orders');
      throw error;
    }
  }

  /**
   * Start next turn: increment number, reset phase to orders.
   */
  nextTurn(): void {
    this.state.turnNumber++;
    this.state.turnId = crypto.randomUUID();
    this.state.phase = 'orders';
    this.state.readyUsers.clear();
    this.state.startedAt = null;
    this.state.checkpointRef = null;
    this.state.reportRef = null;
    this.state.paused = false;
    
    // New seed for next turn
    this.state.seed = Math.floor(Math.random() * 0xFFFFFFFF);
    
    if (this.onPhaseChange) this.onPhaseChange('orders');
  }

  /**
   * Undo turn: restore previous checkpoint (GM only).
   * Implementation requires checkpoint storage integration.
   */
  async undoTurn(previousCheckpoint: Checkpoint): Promise<void> {
    if (this.state.turnNumber === 0) {
      throw new Error('Cannot undo: no previous turn');
    }

    this.state.turnNumber--;
    this.state.phase = 'orders';
    this.state.checkpointRef = previousCheckpoint.poolHash;
    this.state.readyUsers.clear();
    
    // Restore ModelPool from checkpoint via SimWorker
    await this.simWorker.setPool(previousCheckpoint.pool as any);
    
    if (this.onPhaseChange) this.onPhaseChange('orders');
  }

  /**
   * Control simulation in realtime mode (pause/resume/rate).
   */
  control(action: 'pause' | 'resume' | 'setRate', value?: number): void {
    if (this.state.mode !== 'realtime') {
      throw new Error('Control only available in realtime mode');
    }

    switch (action) {
      case 'pause':
        this.state.paused = true;
        break;
      case 'resume':
        this.state.paused = false;
        break;
      case 'setRate':
        if (value !== undefined && value > 0) {
          this.state.tickRate = value;
        }
        break;
    }
  }

  /**
   * Check if all required users are ready.
   */
  allReady(requiredUsers?: UserId[]): boolean {
    if (!requiredUsers || requiredUsers.length === 0) {
      return this.state.readyUsers.size > 0;
    }
    return requiredUsers.every(id => this.state.readyUsers.has(id));
  }

  /**
   * Get ready users list.
   */
  getReadyUsers(): UserId[] {
    return Array.from(this.state.readyUsers);
  }
}
