import type { DetectionCell, FactionId, UnitId, UnitView } from './types.js';
import type { WallData } from './types.js';

/**
 * DetectionGrid - Faction-based visibility computation for strategic play.
 * 
 * Responsibilities:
 * - Maintains coarse grid (default 5 grid squares per cell)
 * - Tracks which units detect which cells based on detection radius
 * - Computes LOS against walls per cell pair (cached)
 * - Provides visible-index bitmap per faction for efficient projection
 * 
 * Performance:
 * - O(n) update where n = number of units
 * - Cached LOS invalidation on wall changes
 * - Bitmap filtering avoids per-user computation
 */
export class DetectionGrid {
  private cellSize: number;  // grid units per cell
  private cells: Map<string, DetectionCell>;
  private unitDetections: Map<UnitId, Set<string>>;  // unit -> detected cells
  private losCache: Map<string, boolean>;  // "cellA-cellB" -> hasLOS
  private walls: WallData[] = [];

  constructor(cellSize: number = 5) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.unitDetections = new Map();
    this.losCache = new Map();
  }

  /**
   * Get cell key from world coordinates.
   */
  private cellKey(x: number, y: number): string {
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    return `${cx},${cy}`;
  }

  /**
   * Update unit's position and recompute detections.
   */
  updateUnit(unit: UnitView, x: number, y: number): void {
    const cellKey = this.cellKey(x, y);
    
    // Ensure cell exists
    if (!this.cells.has(cellKey)) {
      this.cells.set(cellKey, {
        factionId: unit.factionId,
        detectedUnitIds: new Set(),
        lastUpdated: Date.now()
      });
    }

    // Remove from old cells
    const oldCells = this.unitDetections.get(unit.id);
    if (oldCells) {
      for (const oldKey of oldCells) {
        const cell = this.cells.get(oldKey);
        if (cell) {
          cell.detectedUnitIds.delete(unit.id);
        }
      }
      oldCells.clear();
    } else {
      this.unitDetections.set(unit.id, new Set());
    }

    // Add to new cell(s) based on detection radius
    const detectionRadius = this.getDetectionRadius(unit);
    const affectedCells = this.getAffectedCells(x, y, detectionRadius);
    
    for (const key of affectedCells) {
      if (!this.cells.has(key)) {
        this.cells.set(key, {
          factionId: unit.factionId,
          detectedUnitIds: new Set(),
          lastUpdated: Date.now()
        });
      }
      const cell = this.cells.get(key)!;
      cell.detectedUnitIds.add(unit.id);
      cell.lastUpdated = Date.now();
      
      this.unitDetections.get(unit.id)!.add(key);
    }
  }

  /**
   * Get detection radius for a unit (from RulesModule or default).
   */
  private getDetectionRadius(unit: UnitView): number {
    // Default: 3 cells for most units, can be overridden by RulesModule
    return unit.profile?.leadership ? 4 : 3;
  }

  /**
   * Get all cells within radius of a point.
   */
  private getAffectedCells(x: number, y: number, radius: number): string[] {
    const cells: string[] = [];
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    const rCells = Math.ceil(radius);
    
    for (let dx = -rCells; dx <= rCells; dx++) {
      for (let dy = -rCells; dy <= rCells; dy++) {
        // Check if center of cell is within radius
        const cellX = (cx + dx) * this.cellSize + this.cellSize / 2;
        const cellY = (cy + dy) * this.cellSize + this.cellSize / 2;
        const dist = Math.sqrt((cellX - x) ** 2 + (cellY - y) ** 2);
        
        if (dist <= radius * this.cellSize) {
          cells.push(`${cx + dx},${cy + dy}`);
        }
      }
    }
    
    return cells;
  }

  /**
   * Check if two cells have line of sight (cached).
   */
  hasLOS(cellA: string, cellB: string): boolean {
    const cacheKey = cellA < cellB ? `${cellA}-${cellB}` : `${cellB}-${cellA}`;
    
    if (this.losCache.has(cacheKey)) {
      return this.losCache.get(cacheKey)!;
    }

    // Parse cell coordinates
    const [ax, ay] = cellA.split(',').map(Number);
    const [bx, by] = cellB.split(',').map(Number);
    
    // Simple LOS check: trace line between cell centers, check wall intersections
    const axWorld = ax * this.cellSize + this.cellSize / 2;
    const ayWorld = ay * this.cellSize + this.cellSize / 2;
    const bxWorld = bx * this.cellSize + this.cellSize / 2;
    const byWorld = by * this.cellSize + this.cellSize / 2;
    
    let hasLineOfSight = true;
    
    for (const wall of this.walls) {
      if (wall.restrictSight && this.lineIntersectsWall(axWorld, ayWorld, bxWorld, byWorld, wall)) {
        hasLineOfSight = false;
        break;
      }
    }
    
    this.losCache.set(cacheKey, hasLineOfSight);
    return hasLineOfSight;
  }

  /**
   * Check if a line segment intersects a wall segment.
   */
  private lineIntersectsWall(
    x0: number, y0: number, x1: number, y1: number,
    wall: WallData
  ): boolean {
    // Line-line intersection algorithm
    const denom = (wall.y1 - wall.y0) * (x1 - x0) - (wall.x1 - wall.x0) * (y1 - y0);
    if (denom === 0) return false; // Parallel
    
    const ua = ((wall.x1 - wall.x0) * (y0 - wall.y0) - (wall.y1 - wall.y0) * (x0 - wall.x0)) / denom;
    const ub = ((x1 - x0) * (y0 - wall.y0) - (y1 - y0) * (x0 - wall.x0)) / denom;
    
    return ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1;
  }

  /**
   * Get all units visible to a faction.
   * Returns Set of UnitIds that are detected by the faction or its allies.
   */
  getVisibleUnits(factionId: FactionId, allFactions: Array<{ id: FactionId; allies: FactionId[] }>): Set<UnitId> {
    const visible = new Set<UnitId>();
    
    // Find allied factions (including self)
    const faction = allFactions.find(f => f.id === factionId);
    const alliedIds = faction ? [factionId, ...faction.allies] : [factionId];
    
    // Collect all cells detected by allied factions
    for (const [cellKey, cell] of this.cells) {
      if (alliedIds.includes(cell.factionId)) {
        for (const unitId of cell.detectedUnitIds) {
          visible.add(unitId);
        }
      }
    }
    
    return visible;
  }

  /**
   * Invalidate LOS cache when walls change.
   */
  invalidateLOS(): void {
    this.losCache.clear();
  }

  /**
   * Update walls and invalidate LOS cache.
   */
  setWalls(walls: WallData[]): void {
    this.walls = walls;
    this.invalidateLOS();
  }

  /**
   * Remove a unit from the grid.
   */
  removeUnit(unitId: UnitId): void {
    const cells = this.unitDetections.get(unitId);
    if (cells) {
      for (const key of cells) {
        const cell = this.cells.get(key);
        if (cell) {
          cell.detectedUnitIds.delete(unitId);
        }
      }
      this.unitDetections.delete(unitId);
    }
  }

  /**
   * Clear all data.
   */
  clear(): void {
    this.cells.clear();
    this.unitDetections.clear();
    this.losCache.clear();
  }
}
