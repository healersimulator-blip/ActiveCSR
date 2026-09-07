import * as PIXI from "pixi.js";
import type { TokenDoc } from "../../core/types";

export interface TokenLayerOptions {
  gridSize: number;
}

export class TokenLayer extends PIXI.Container {
  private _tokens: Map<string, PIXI.Container> = new Map();
  private _gridSize: number;

  constructor(options: TokenLayerOptions) {
    super();
    this._gridSize = options.gridSize;
    this.eventMode = "static";
    this.sortableChildren = true;
    this.zIndex = 5; // Between Walls and Tiles(above) per §9
  }

  addToken(token: TokenDoc): void {
    if (this._tokens.has(token._id)) {
      this.updateToken(token);
      return;
    }

    const container = new PIXI.Container();
    container.eventMode = "static";
    container.hitArea = new PIXI.Rectangle(0, 0, this._gridSize, this._gridSize);
    
    // Create token circle
    const graphics = new PIXI.Graphics();
    graphics.circle(this._gridSize / 2, this._gridSize / 2, this._gridSize / 2 - 2);
    graphics.fill({ color: 0x3498db });
    graphics.stroke({ width: 2, color: 0xffffff });
    container.addChild(graphics);

    // Token name label
    if (token.name) {
      const text = new PIXI.Text({
        text: token.name,
        style: {
          fontSize: 12,
          fill: 0xffffff,
          stroke: { color: 0x000000, width: 2 },
        },
      });
      text.anchor.set(0.5, 0);
      text.x = this._gridSize / 2;
      text.y = this._gridSize + 2;
      container.addChild(text);
    }

    container.x = (token.x ?? 0) * this._gridSize;
    container.y = (token.y ?? 0) * this._gridSize;
    container.rotation = (token.rotation ?? 0) * (Math.PI / 180);

    this.addChild(container);
    this._tokens.set(token._id, container);
  }

  updateToken(token: TokenDoc): void {
    const container = this._tokens.get(token._id);
    if (!container) {
      this.addToken(token);
      return;
    }

    container.x = (token.x ?? 0) * this._gridSize;
    container.y = (token.y ?? 0) * this._gridSize;
    container.rotation = (token.rotation ?? 0) * (Math.PI / 180);
  }

  removeToken(tokenId: string): void {
    const container = this._tokens.get(tokenId);
    if (container) {
      this.removeChild(container);
      container.destroy({ children: true });
      this._tokens.delete(tokenId);
    }
  }

  clear(): void {
    for (const [_tokenId, container] of this._tokens) {
      this.removeChild(container);
      container.destroy({ children: true });
    }
    this._tokens.clear();
  }

  getToken(tokenId: string): PIXI.Container | undefined {
    return this._tokens.get(tokenId);
  }

  get tokens(): ReadonlyMap<string, PIXI.Container> {
    return this._tokens;
  }
}
