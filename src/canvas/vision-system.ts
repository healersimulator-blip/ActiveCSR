import { Container, Graphics } from 'pixi.js';
import type { TokenDoc, WallSegment } from '../../core/types';

export interface VisibilityPolygon {
  points: Array<{ x: number; y: number }>;
  tokenX: number;
  tokenY: number;
  visionRadius: number;
}

export class VisionSystem {
  private wallLayer?: { walls: WallSegment[]; testLineOfSight: (x0: number, y0: number, x1: number, y1: number, options?: any) => boolean };

  public setWallLayer(wallLayer: { walls: WallSegment[]; testLineOfSight: (x0: number, y0: number, x1: number, y1: number, options?: any) => boolean }): void {
    this.wallLayer = wallLayer;
  }

  /**
   * Compute visibility polygon for a token using angular sweep algorithm O(n log n)
   */
  public computeVisibility(token: TokenDoc, walls: WallSegment[]): VisibilityPolygon {
    const tokenX = token.x ?? 0;
    const tokenY = token.y ?? 0;
    const visionRadius = token.vision?.dim ?? 60;

    // Collect all wall endpoints and intersection points as angles
    const angles: Set<number> = new Set();
    const angleToPoints: Map<number, Array<{ x: number; y: number }>> = new Map();

    // Add angles to wall endpoints
    for (const wall of walls) {
      const endpoints = [
        { x: wall.x0, y: wall.y0 },
        { x: wall.x1, y: wall.y1 },
      ];

      for (const point of endpoints) {
        const angle = Math.atan2(point.y - tokenY, point.x - tokenX);
        const normalizedAngle = this.normalizeAngle(angle);
        
        if (!angleToPoints.has(normalizedAngle)) {
          angleToPoints.set(normalizedAngle, []);
        }
        angleToPoints.get(normalizedAngle)!.push(point);

        // Also add slightly offset angles to handle edge cases
        const epsilon = 0.0001;
        angles.add(this.normalizeAngle(normalizedAngle - epsilon));
        angles.add(normalizedAngle);
        angles.add(this.normalizeAngle(normalizedAngle + epsilon));
      }
    }

    // Cast rays at each angle and find closest intersection
    const visiblePoints: Array<{ x: number; y: number }> = [];
    const sortedAngles = Array.from(angles).sort((a, b) => a - b);

    for (const angle of sortedAngles) {
      const rayEnd = {
        x: tokenX + Math.cos(angle) * visionRadius,
        y: tokenY + Math.sin(angle) * visionRadius,
      };

      let closestDist = visionRadius;
      let closestPoint = rayEnd;

      // Check intersection with all walls
      for (const wall of walls) {
        const hit = this.rayIntersectWall(
          tokenX, tokenY, rayEnd.x, rayEnd.y,
          wall.x0, wall.y0, wall.x1, wall.y1
        );

        if (hit) {
          const dist = Math.sqrt(
            (hit.x - tokenX) ** 2 + (hit.y - tokenY) ** 2
          );

          if (dist < closestDist) {
            closestDist = dist;
            closestPoint = hit;
          }
        }
      }

      visiblePoints.push(closestPoint);
    }

    // Close the polygon
    if (visiblePoints.length > 0) {
      visiblePoints.push(visiblePoints[0]);
    }

    return {
      points: visiblePoints,
      tokenX,
      tokenY,
      visionRadius,
    };
  }

  /**
   * Render visibility polygon to graphics object
   */
  public renderVisibility(graphics: Graphics, polygon: VisibilityPolygon, color: number = 0xffffff, alpha: number = 0.3): void {
    if (polygon.points.length === 0) return;

    graphics.beginPath();
    graphics.moveTo(polygon.points[0].x, polygon.points[0].y);

    for (let i = 1; i < polygon.points.length; i++) {
      graphics.lineTo(polygon.points[i].x, polygon.points[i].y);
    }

    graphics.closePath();
    graphics.setFillStyle({ color, alpha });
    graphics.fillPath();
  }

  /**
   * Test if a point is visible from token position
   */
  public isPointVisible(token: TokenDoc, targetX: number, targetY: number, walls: WallSegment[]): boolean {
    const tokenX = token.x ?? 0;
    const tokenY = token.y ?? 0;
    const visionRadius = token.vision?.dim ?? 60;

    // Check distance
    const dx = targetX - tokenX;
    const dy = targetY - tokenY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance > visionRadius) {
      return false;
    }

    // Check line of sight through walls
    return !this.wallLayer || this.wallLayer.testLineOfSight(tokenX, tokenY, targetX, targetY, { sight: true });
  }

  /**
   * Ray-wall intersection test
   */
  private rayIntersectWall(
    rx: number, ry: number, rex: number, rey: number,
    wx0: number, wy0: number, wx1: number, wy1: number
  ): { x: number; y: number } | null {
    const denom = (wy1 - wy0) * (rex - rx) - (wx1 - wx0) * (rey - ry);

    if (denom === 0) return null; // Parallel

    const t = ((wx1 - wx0) * (ry - wy0) - (wy1 - wy0) * (rx - wx0)) / denom;
    const u = ((rex - rx) * (ry - wy0) - (rey - ry) * (rx - wx0)) / denom;

    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return {
        x: rx + t * (rex - rx),
        y: ry + t * (rey - ry),
      };
    }

    return null;
  }

  private normalizeAngle(angle: number): number {
    while (angle < -Math.PI) angle += 2 * Math.PI;
    while (angle > Math.PI) angle -= 2 * Math.PI;
    return angle;
  }
}

// Web Worker entry point for off-thread vision computation
const workerCode = `
import { VisionSystem } from './vision-system';

const visionSystem = new VisionSystem();

self.onmessage = function(e: MessageEvent<{
  type: 'compute' | 'setWalls';
  token?: any;
  walls?: any[];
}>): void {
  if (e.data.type === 'compute' && e.data.token && e.data.walls) {
    const polygon = visionSystem.computeVisibility(e.data.token, e.data.walls);
    self.postMessage({ type: 'visibility', polygon });
  } else if (e.data.type === 'setWalls' && e.data.walls) {
    // Walls are passed with each compute call for simplicity
  }
};
`;

export function createVisionWorker(): Worker {
  const blob = new Blob([workerCode], { type: 'application/javascript' });
  const url = URL.createObjectURL(blob);
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  return worker;
}
