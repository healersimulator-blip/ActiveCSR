import * as PIXI from "pixi.js";

export interface CanvasConfig {
  backgroundColor: number;
  gridColor: number;
  gridSize: number;
}

export class CanvasApp {
  public app: PIXI.Application;
  public container: PIXI.Container;
  public config: CanvasConfig;
  private _scene: any | null = null;

  constructor(config: Partial<CanvasConfig> = {}) {
    this.config = {
      backgroundColor: config.backgroundColor ?? 0x2d2d2d,
      gridColor: config.gridColor ?? 0x444444,
      gridSize: config.gridSize ?? 100,
    };
    
    this.app = new PIXI.Application();
    this.container = new PIXI.Container();
  }

  async init(canvasElement: HTMLCanvasElement, width: number, height: number): Promise<void> {
    await this.app.init({
      canvas: canvasElement,
      width,
      height,
      backgroundColor: this.config.backgroundColor,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });
    
    this.app.stage.addChild(this.container);
    this.container.eventMode = "static";
    this.container.sortableChildren = true;
  }

  setScene(scene: any): void {
    this._scene = scene;
    // TODO: Load background, grid, tokens from scene
    console.log("Scene loaded:", scene.name);
  }

  get scene(): any | null {
    return this._scene;
  }

  resize(width: number, height: number): void {
    this.app.renderer.resize(width, height);
  }

  destroy(): void {
    this.app.destroy(true, { children: true });
  }
}
