import * as PIXI from "pixi.js";

export interface BackgroundLayerOptions {
  sceneId: string;
}

export class BackgroundLayer extends PIXI.Container {
  private _background: PIXI.Sprite | null = null;
  private _sceneId: string;

  constructor(options: BackgroundLayerOptions) {
    super();
    this._sceneId = options.sceneId;
    this.zIndex = 0; // Bottom layer per §9
    this.eventMode = "none";
  }

  async setImage(texture: PIXI.Texture): Promise<void> {
    if (this._background) {
      this.removeChild(this._background);
      this._background.destroy({ texture: false });
    }

    this._background = new PIXI.Sprite(texture);
    this._background.eventMode = "none";
    this.addChildAt(this._background, 0);
  }

  async loadImage(url: string): Promise<void> {
    try {
      const texture = await PIXI.Assets.load(url);
      await this.setImage(texture);
    } catch (error) {
      console.error("Failed to load background image:", error);
    }
  }

  clear(): void {
    if (this._background) {
      this.removeChild(this._background);
      this._background.destroy({ texture: false });
      this._background = null;
    }
  }

  get background(): PIXI.Sprite | null {
    return this._background;
  }

  get sceneId(): string {
    return this._sceneId;
  }
}
