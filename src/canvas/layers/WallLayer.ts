import { Container, Graphics, Color } from 'pixi.js';
import type { Scene, WallDoc } from '../../core/types';
import { SpatialHash } from '../spatial/spatial-hash';

export interface WallSegment {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  door: 'none' | 'door' | 'secret' | 'portal';
  doorState?: 'closed' | 'open';
  sense: {
    light: boolean;
    sound: boolean;
    sight: boolean;
    move: boolean;
  };
  oneWay?: {
    x: number;
    y: number;
  };
}

export class WallLayer extends Container {
  public walls: WallSegment[] = [];
  private wallGraphics: Graphics;
  private gmGraphics: Graphics;
  private spatialHash: SpatialHash;

  constructor() {
    super();
    this.wallGraphics = new Graphics();
    this.gmGraphics = new Graphics();
    this.spatialHash = new SpatialHash(100);
    this.addChild(this.wallGraphics);
    this.addChild(this.gmGraphics);
  }

  public initialize(scene: Scene): void {
    this.walls = [];
    
    if (scene.tokens && Array.isArray(scene.tokens)) {
      // Note: walls are typically at scene level in Foundry, but checking tokens for embedded walls
      for (const token of scene.tokens) {
        if (token.flags?.walls && Array.isArray(token.flags.walls)) {
          this.walls.push(...token.flags.walls);
        }
      }
    }

    // Rebuild spatial hash
    this.spatialHash.clear();
    for (const wall of this.walls) {
      this.spatialHash.insert(wall.id, {
        minX: Math.min(wall.x0, wall.x1),
        minY: Math.min(wall.y0, wall.y1),
        maxX: Math.max(wall.x0, wall.x1),
        maxY: Math.max(wall.y0, wall.y1),
      });
    }

    this.render();
  }

  public setWalls(walls: WallSegment[]): void {
    this.walls = walls;
    
    this.spatialHash.clear();
    for (const wall of this.walls) {
      this.spatialHash.insert(wall.id, {
        minX: Math.min(wall.x0, wall.x1),
        minY: Math.min(wall.y0, wall.y1),
        maxX: Math.max(wall.x0, wall.x1),
        maxY: Math.max(wall.y0, wall.y1),
      });
    }

    this.render();
  }

  private render(): void {
    this.wallGraphics.clear();
    this.gmGraphics.clear();

    for (const wall of this.walls) {
      const isDoor = wall.door !== 'none';
      const isSecret = wall.door === 'secret';
      const isOpen = isDoor && wall.doorState === 'open';

      // Determine color based on door state
      let color: number;
      if (isSecret) {
        color = 0x800080; // Purple for secret
      } else if (isOpen) {
        color = 0x00ff00; // Green for open door
      } else if (isDoor) {
        color = 0xff0000; // Red for closed door
      } else {
        color = 0x666666; // Gray for normal wall
      }

      // Draw wall segment
      this.wallGraphics.setStrokeStyle({ width: 4, color, alpha: 0.8 });
      this.wallGraphics.moveTo(wall.x0, wall.y0);
      this.wallGraphics.lineTo(wall.x1, wall.y1);

      // Draw one-way indicator if present
      if (wall.oneWay) {
        const midX = (wall.x0 + wall.x1) / 2;
        const midY = (wall.y0 + wall.y1) / 2;
        const dx = wall.x1 - wall.x0;
        const dy = wall.y1 - wall.y0;
        const len = Math.sqrt(dx * dx + dy * dy);
        const nx = -dy / len;
        const ny = dx / len;
        
        this.gmGraphics.setStrokeStyle({ width: 2, color: 0xffff00, alpha: 0.6 });
        this.gmGraphics.moveTo(midX, midY);
        this.gmGraphics.lineTo(midX + nx * 20, midY + ny * 20);
        
        // Arrow head
        const arrowSize = 8;
        const angle = Math.atan2(ny, nx);
        this.gmGraphics.moveTo(midX + nx * 20, midY + ny * 20);
        this.gmGraphics.lineTo(
          midX + nx * 20 - arrowSize * Math.cos(angle - Math.PI / 6),
          midY + ny * 20 - arrowSize * Math.sin(angle - Math.PI / 6)
        );
        this.gmGraphics.moveTo(midX + nx * 20, midY + ny * 20);
        this.gmGraphics.lineTo(
          midX + nx * 20 - arrowSize * Math.cos(angle + Math.PI / 6),
          midY + ny * 20 - arrowSize * Math.sin(angle + Math.PI / 6)
        );
      }

      // Draw door state indicator (GM only)
      if (isDoor) {
        const midX = (wall.x0 + wall.x1) / 2;
        const midY = (wall.y0 + wall.y1) / 2;
        
        this.gmGraphics.beginPath();
        this.gmGraphics.arc(midX, midY, 6, 0, Math.PI * 2);
        this.gmGraphics.setFillStyle({ color: isOpen ? 0x00ff00 : 0xff0000, alpha: 0.8 });
        this.gmGraphics.fillPath();
      }
    }
  }

  public getWallsInRect(x: number, y: number, width: number, height: number): WallSegment[] {
    const ids = this.spatialHash.queryRect(x, y, width, height);
    return ids.map(id => this.walls.find(w => w.id === id)).filter((w): w is WallSegment => !!w);
  }

  public updateWall(wallId: string, updates: Partial<WallSegment>): void {
    const index = this.walls.findIndex(w => w.id === wallId);
    if (index !== -1) {
      const oldWall = this.walls[index];
      this.walls[index] = { ...oldWall, ...updates };
      
      // Update spatial hash
      const wall = this.walls[index];
      this.spatialHash.remove(wallId);
      this.spatialHash.insert(wallId, {
        minX: Math.min(wall.x0, wall.x1),
        minY: Math.min(wall.y0, wall.y1),
        maxX: Math.max(wall.x0, wall.x1),
        maxY: Math.max(wall.y0, wall.y1),
      });
      
      this.render();
    }
  }

  public toggleDoor(wallId: string): void {
    const wall = this.walls.find(w => w.id === wallId);
    if (wall && wall.door !== 'none') {
      const newState = wall.doorState === 'open' ? 'closed' : 'open';
      this.updateWall(wallId, { doorState: newState });
    }
  }

  public testLineOfSight(x0: number, y0: number, x1: number, y1: number, options: {
    sight?: boolean;
    sound?: boolean;
    light?: boolean;
    move?: boolean;
  } = {}): boolean {
    const senses = {
      sight: options.sight ?? true,
      sound: options.sound ?? false,
      light: options.light ?? false,
      move: options.move ?? false,
    };

    // Find all walls that intersect the line
    const intersections = this.getIntersections(x0, y0, x1, y1);
    
    for (const hit of intersections) {
      const wall = hit.wall;
      
      // Check if wall blocks the requested sense
      if (senses.sight && !wall.sense.sight) continue;
      if (senses.sound && !wall.sense.sound) continue;
      if (senses.light && !wall.sense.light) continue;
      if (senses.move && !wall.sense.move) continue;

      // Check one-way walls
      if (wall.oneWay) {
        const wallDx = wall.x1 - wall.x0;
        const wallDy = wall.y1 - wall.y0;
        const normalX = -wallDy;
        const normalY = wallDx;
        const lineDx = x1 - x0;
        const lineDy = y1 - y0;
        const dot = lineDx * normalX + lineDy * normalY;
        
        // If approaching from the blocked side, ignore this wall
        if (dot < 0) continue;
      }

      // Closed doors block, open doors don't
      if (wall.door !== 'none' && wall.doorState === 'open') continue;

      // This wall blocks the line
      return false;
    }

    return true;
  }

  private getIntersections(x0: number, y0: number, x1: number, y1: number): Array<{
    wall: WallSegment;
    t: number;
    x: number;
    y: number;
  }> {
    const intersections: Array<{ wall: WallSegment; t: number; x: number; y: number }> = [];
    
    // Get candidate walls from spatial hash
    const minX = Math.min(x0, x1) - 1;
    const maxX = Math.max(x0, x1) + 1;
    const minY = Math.min(y0, y1) - 1;
    const maxY = Math.max(y0, y1) + 1;
    
    const candidates = this.getWallsInRect(minX, minY, maxX - minX, maxY - minY);

    for (const wall of candidates) {
      const hit = this.lineIntersectLine(
        x0, y0, x1, y1,
        wall.x0, wall.y0, wall.x1, wall.y1
      );
      
      if (hit) {
        intersections.push({
          wall,
          t: hit.t1,
          x: hit.x,
          y: hit.y,
        });
      }
    }

    // Sort by distance from start point
    intersections.sort((a, b) => a.t - b.t);
    
    return intersections;
  }

  private lineIntersectLine(
    x1: number, y1: number, x2: number, y2: number,
    x3: number, y3: number, x4: number, y4: number
  ): { x: number; y: number; t1: number; t2: number } | null {
    const denom = (y4 - y3) * (x2 - x1) - (x4 - x3) * (y2 - y1);
    
    if (denom === 0) return null; // Parallel lines

    const ua = ((x4 - x3) * (y1 - y3) - (y4 - y3) * (x1 - x3)) / denom;
    const ub = ((x2 - x1) * (y1 - y3) - (y2 - y1) * (x1 - x3)) / denom;

    if (ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1) {
      return {
        x: x1 + ua * (x2 - x1),
        y: y1 + ua * (y2 - y1),
        t1: ua,
        t2: ub,
      };
    }

    return null;
  }
}
