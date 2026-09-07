import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Scene, TileDoc } from '../../core/types';

export interface TileObject {
  id: string;
  textureUrl?: string;
  textureHash?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  alpha: number;
  tint: number;
  occlusionMode: 'none' | 'roof' | 'fade';
  elevation: number;
  aboveTokens: boolean;
}

export class TileLayer extends Container {
  private tiles: TileObject[] = [];
  private tileContainers: Map<string, Container> = new Map();
  private belowTokensLayer: Container;
  private aboveTokensLayer: Container;
  private roofOcclusionGraphics: Graphics;

  constructor() {
    super();
    this.belowTokensLayer = new Container();
    this.aboveTokensLayer = new Container();
    this.roofOcclusionGraphics = new Graphics();
    
    this.addChild(this.belowTokensLayer);
    this.addChild(this.aboveTokensLayer);
    this.addChild(this.roofOcclusionGraphics);
  }

  public initialize(scene: Scene): void {
    this.clear();
    
    if (scene.tiles && Array.isArray(scene.tiles)) {
      for (const tileDoc of scene.tiles) {
        this.addTile(tileDoc);
      }
    }

    this.renderOcclusion();
  }

  private clear(): void {
    // Remove all existing tiles
    for (const container of this.tileContainers.values()) {
      this.belowTokensLayer.removeChild(container);
      this.aboveTokensLayer.removeChild(container);
    }
    this.tileContainers.clear();
    this.tiles = [];
  }

  public addTile(tileDoc: TileDoc | Partial<TileObject>): void {
    const tile: TileObject = {
      id: tileDoc.id || `tile-${Date.now()}`,
      textureUrl: tileDoc.texture?.src,
      textureHash: tileDoc.texture?.hash,
      x: tileDoc.x ?? 0,
      y: tileDoc.y ?? 0,
      width: tileDoc.width ?? 100,
      height: tileDoc.height ?? 100,
      rotation: tileDoc.rotation ?? 0,
      alpha: tileDoc.alpha ?? 1,
      tint: tileDoc.tint ?? 0xffffff,
      occlusionMode: (tileDoc.occlusion as any) ?? 'none',
      elevation: tileDoc.elevation ?? 0,
      aboveTokens: tileDoc.aboveTokens ?? false,
    };

    this.tiles.push(tile);
    this.createTileSprite(tile);
    this.renderOcclusion();
  }

  public removeTile(tileId: string): void {
    const index = this.tiles.findIndex(t => t.id === tileId);
    if (index !== -1) {
      const tile = this.tiles[index];
      const container = this.tileContainers.get(tileId);
      
      if (container) {
        if (tile.aboveTokens) {
          this.aboveTokensLayer.removeChild(container);
        } else {
          this.belowTokensLayer.removeChild(container);
        }
        this.tileContainers.delete(tileId);
      }
      
      this.tiles.splice(index, 1);
      this.renderOcclusion();
    }
  }

  public updateTile(tileId: string, updates: Partial<TileObject>): void {
    const tile = this.tiles.find(t => t.id === tileId);
    if (tile) {
      Object.assign(tile, updates);
      
      const container = this.tileContainers.get(tileId);
      if (container) {
        container.position.set(tile.x, tile.y);
        container.rotation = tile.rotation;
        container.alpha = tile.alpha;
        
        if (container.children[0] instanceof Sprite) {
          const sprite = container.children[0] as Sprite;
          sprite.width = tile.width;
          sprite.height = tile.height;
          sprite.tint = tile.tint;
        }
        
        // Move to correct layer if aboveTokens changed
        const wasBelow = !tile.aboveTokens;
        const shouldBeBelow = !updates.aboveTokens ?? true;
        
        if (wasBelow !== shouldBeBelow) {
          if (shouldBeBelow) {
            this.belowTokensLayer.addChild(container);
            this.aboveTokensLayer.removeChild(container);
          } else {
            this.aboveTokensLayer.addChild(container);
            this.belowTokensLayer.removeChild(container);
          }
        }
      }
      
      this.renderOcclusion();
    }
  }

  private createTileSprite(tile: TileObject): void {
    const container = new Container();
    container.position.set(tile.x, tile.y);
    container.rotation = tile.rotation;
    container.alpha = tile.alpha;

    // Create placeholder sprite (in real implementation, load from texture hash/URL)
    const sprite = new Sprite(Texture.WHITE);
    sprite.width = tile.width;
    sprite.height = tile.height;
    sprite.tint = tile.tint;

    container.addChild(sprite);

    // Add to appropriate layer
    if (tile.aboveTokens) {
      this.aboveTokensLayer.addChild(container);
    } else {
      this.belowTokensLayer.addChild(container);
    }

    this.tileContainers.set(tile.id, container);
  }

  private renderOcclusion(): void {
    this.roofOcclusionGraphics.clear();

    // Find all roof tiles
    const roofTiles = this.tiles.filter(t => t.occlusionMode === 'roof');

    if (roofTiles.length === 0) return;

    // Draw darkness overlay where roof tiles exist
    for (const tile of roofTiles) {
      this.roofOcclusionGraphics.save();
      this.roofOcclusionGraphics.translate(tile.x, tile.y);
      this.roofOcclusionGraphics.rotate(tile.rotation);
      
      this.roofOcclusionGraphics.rect(0, 0, tile.width, tile.height);
      this.roofOcclusionGraphics.setFillStyle({ color: 0x000000, alpha: 0.7 });
      this.roofOcclusionGraphics.fillPath();
      
      this.roofOcclusionGraphics.restore();
    }
  }

  /**
   * Set global darkness level for roof occlusion
   */
  public setDarknessLevel(level: number): void {
    this.roofOcclusionGraphics.clear();
    
    const roofTiles = this.tiles.filter(t => t.occlusionMode === 'roof');
    
    for (const tile of roofTiles) {
      this.roofOcclusionGraphics.save();
      this.roofOcclusionGraphics.translate(tile.x, tile.y);
      this.roofOcclusionGraphics.rotate(tile.rotation);
      
      this.roofOcclusionGraphics.rect(0, 0, tile.width, tile.height);
      this.roofOcclusionGraphics.setFillStyle({ color: 0x000000, alpha: level });
      this.roofOcclusionGraphics.fillPath();
      
      this.roofOcclusionGraphics.restore();
    }
  }

  /**
   * Get tiles at a point
   */
  public getTilesAtPoint(x: number, y: number): TileObject[] {
    return this.tiles.filter(tile => {
      // Simple bounding box check (ignoring rotation for simplicity)
      const dx = x - tile.x;
      const dy = y - tile.y;
      return Math.abs(dx) <= tile.width / 2 && Math.abs(dy) <= tile.height / 2;
    });
  }

  /**
   * Load texture for tile from asset cache
   */
  public async loadTileTexture(tileId: string, textureUrl: string): Promise<void> {
    const tile = this.tiles.find(t => t.id === tileId);
    if (!tile) return;

    try {
      const texture = await Texture.fromURL(textureUrl);
      const container = this.tileContainers.get(tileId);
      
      if (container && container.children[0] instanceof Sprite) {
        const sprite = container.children[0] as Sprite;
        sprite.texture = texture;
        sprite.width = tile.width;
        sprite.height = tile.height;
      }
    } catch (error) {
      console.error(`Failed to load texture for tile ${tileId}:`, error);
    }
  }
}
