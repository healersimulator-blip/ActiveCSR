/**
 * SpatialHash - Grid-based spatial indexing for efficient hit-testing and queries.
 * 
 * Features:
 * - O(1) average insertion, deletion, query
 * - Configurable cell size
 * - Supports overlapping objects (multiple ids per cell)
 * - Used by ModelLayer for hit-testing and DetectionGrid seeding
 */
export class SpatialHash {
  private cellSize: number;
  private grid: Map<string, Set<number>>;

  constructor(options: { cellSize?: number } = {}) {
    this.cellSize = options.cellSize || 64;
    this.grid = new Map();
  }

  /**
   * Get cell key from coordinates.
   */
  private cellKey(x: number, y: number): string {
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    return `${cx},${cy}`;
  }

  /**
   * Insert an object into the hash.
   * @param id Object identifier
   * @param x X coordinate
   * @param y Y coordinate
   * @param w Width (optional, for multi-cell objects)
   * @param h Height (optional, for multi-cell objects)
   */
  insert(id: number, x: number, y: number, w: number = 1, h: number = 1): void {
    const cells = this.getCells(x, y, w, h);
    
    for (const key of cells) {
      if (!this.grid.has(key)) {
        this.grid.set(key, new Set());
      }
      this.grid.get(key)!.add(id);
    }
  }

  /**
   * Remove an object from the hash.
   */
  remove(id: number, x: number, y: number, w: number = 1, h: number = 1): void {
    const cells = this.getCells(x, y, w, h);
    
    for (const key of cells) {
      const cell = this.grid.get(key);
      if (cell) {
        cell.delete(id);
        if (cell.size === 0) {
          this.grid.delete(key);
        }
      }
    }
  }

  /**
   * Query for objects at a point.
   * @param x X coordinate
   * @param y Y coordinate
   * @param tolerance Additional radius to search (default 0)
   */
  query(x: number, y: number, tolerance: number = 0): number[] {
    const results = new Set<number>();
    
    // Calculate cell range based on tolerance
    const margin = tolerance > 0 ? Math.ceil(tolerance / this.cellSize) : 0;
    
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    
    for (let dx = -margin; dx <= margin; dx++) {
      for (let dy = -margin; dy <= margin; dy++) {
        const key = `${cx + dx},${cy + dy}`;
        const cell = this.grid.get(key);
        if (cell) {
          for (const id of cell) {
            results.add(id);
          }
        }
      }
    }
    
    return Array.from(results);
  }

  /**
   * Query for objects in a rectangle.
   */
  queryRect(x: number, y: number, w: number, h: number): number[] {
    const results = new Set<number>();
    const cells = this.getCells(x, y, w, h);
    
    for (const key of cells) {
      const cell = this.grid.get(key);
      if (cell) {
        for (const id of cell) {
          results.add(id);
        }
      }
    }
    
    return Array.from(results);
  }

  /**
   * Get all cells that overlap a rectangle.
   */
  private getCells(x: number, y: number, w: number, h: number): string[] {
    const cells: string[] = [];
    
    const minX = Math.floor(x / this.cellSize);
    const maxX = Math.floor((x + w) / this.cellSize);
    const minY = Math.floor(y / this.cellSize);
    const maxY = Math.floor((y + h) / this.cellSize);
    
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        cells.push(`${cx},${cy}`);
      }
    }
    
    return cells;
  }

  /**
   * Clear all data.
   */
  clear(): void {
    this.grid.clear();
  }

  /**
   * Get total number of occupied cells.
   */
  getCellCount(): number {
    return this.grid.size;
  }

  /**
   * Get total number of objects (counting duplicates in overlapping cells).
   */
  getObjectCount(): number {
    let count = 0;
    for (const cell of this.grid.values()) {
      count += cell.size;
    }
    return count;
  }
}
