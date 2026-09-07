import { Container, RenderTexture, Graphics } from 'pixi.js';
import type { UserDoc } from '../../core/types';

export class FogSystem extends Container {
  private fogTextures: Map<string, RenderTexture> = new Map(); // Per-user fog textures
  private exploredGraphics: Map<string, Graphics> = new Map();
  private currentUserId: string | null = null;

  constructor() {
    super();
  }

  public setCurrentUser(userId: string): void {
    this.currentUserId = userId;
    
    if (!this.fogTextures.has(userId)) {
      this.createFogForUser(userId);
    }
  }

  private createFogForUser(userId: string): void {
    const texture = RenderTexture.create({ width: 2048, height: 2048 });
    const graphics = new Graphics();
    
    // Initialize with full darkness (unexplored)
    graphics.rect(0, 0, 2048, 2048);
    graphics.setFillStyle({ color: 0x000000, alpha: 1.0 });
    graphics.fillPath();
    
    this.fogTextures.set(userId, texture);
    this.exploredGraphics.set(userId, graphics);
    this.addChild(graphics);
  }

  /**
   * Reveal fog in a circular area around a point
   */
  public revealFog(x: number, y: number, radius: number, permanent: boolean = true): void {
    if (!this.currentUserId) return;

    const graphics = this.exploredGraphics.get(this.currentUserId);
    if (!graphics) return;

    // Clear the revealed area (make transparent to show scene underneath)
    graphics.beginPath();
    graphics.arc(x, y, radius, 0, Math.PI * 2);
    graphics.setBlendMode('destination-out');
    graphics.setFillStyle({ color: 0xffffff, alpha: 1.0 });
    graphics.fillPath();
    graphics.setBlendMode('normal');

    if (permanent) {
      // Persist to host
      this.persistFog();
    }
  }

  /**
   * Reveal visibility polygon (for token vision)
   */
  public revealPolygon(points: Array<{ x: number; y: number }>): void {
    if (!this.currentUserId || points.length === 0) return;

    const graphics = this.exploredGraphics.get(this.currentUserId);
    if (!graphics) return;

    graphics.beginPath();
    graphics.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      graphics.lineTo(points[i].x, points[i].y);
    }
    graphics.closePath();
    graphics.setBlendMode('destination-out');
    graphics.setFillStyle({ color: 0xffffff, alpha: 1.0 });
    graphics.fillPath();
    graphics.setBlendMode('normal');

    this.persistFog();
  }

  /**
   * Get fog exploration data for persistence
   */
  public getFogData(): Uint8ClampedArray | null {
    if (!this.currentUserId) return null;

    const texture = this.fogTextures.get(this.currentUserId);
    if (!texture) return null;

    // Read pixels from texture (downscaled for storage efficiency)
    const renderer = null; // Would need access to Pixi renderer
    // This would be called by host to persist fog state
    return null;
  }

  /**
   * Load fog data from persistence
   */
  public loadFogData(data: Uint8ClampedArray): void {
    if (!this.currentUserId) return;

    const graphics = this.exploredGraphics.get(this.currentUserId);
    if (!graphics) return;

    // Recreate fog from loaded data
    graphics.clear();
    
    // Draw the loaded fog mask
    // In practice, this would reconstruct from the pixel data
    graphics.rect(0, 0, 2048, 2048);
    graphics.setFillStyle({ color: 0x000000, alpha: 0.5 });
    graphics.fillPath();
  }

  /**
   * Send fog updates to host for persistence
   */
  private persistFog(): void {
    if (!this.currentUserId) return;

    // In a real implementation, this would:
    // 1. Read the texture pixels (downscaled)
    // 2. Compress to PNG
    // 3. Send to host via fog.put message
    // For now, this is a placeholder for the integration
    
    // Example of what would be sent:
    // const fogData = this.getFogData();
    // if (fogData) {
    //   const blob = await canvas.toBlob('image/png');
    //   sendToHost({ type: 'fog.put', sceneId, userId, blob });
    // }
  }

  /**
   * Clear all fog for current user (GM action)
   */
  public clearFog(): void {
    if (!this.currentUserId) return;

    const graphics = this.exploredGraphics.get(this.currentUserId);
    if (!graphics) return;

    graphics.clear();
    graphics.rect(0, 0, 2048, 2048);
    graphics.setFillStyle({ color: 0x000000, alpha: 1.0 });
    graphics.fillPath();

    this.persistFog();
  }

  /**
   * Resize fog texture
   */
  public resize(width: number, height: number): void {
    for (const [userId, texture] of this.fogTextures.entries()) {
      texture.resize(width, height);
      
      const graphics = this.exploredGraphics.get(userId);
      if (graphics) {
        graphics.clear();
        graphics.rect(0, 0, width, height);
        graphics.setFillStyle({ color: 0x000000, alpha: 1.0 });
        graphics.fillPath();
      }
    }
  }
}
