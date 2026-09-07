import * as PIXI from "pixi.js";

export interface GridLayerOptions {
  gridSize: number;
  gridType: "square" | "hex" | "gridless";
  gridColor: number;
  gridAlpha: number;
}

export class GridLayer extends PIXI.Graphics {
  private _gridSize: number;
  private _gridType: "square" | "hex" | "gridless";
  private _gridColor: number;
  private _gridAlpha: number;
  private _width: number = 0;
  private _height: number = 0;

  constructor(options: GridLayerOptions) {
    super();
    this._gridSize = options.gridSize;
    this._gridType = options.gridType;
    this._gridColor = options.gridColor;
    this._gridAlpha = options.gridAlpha ?? 0.5;
    this.zIndex = 2; // After Background, before Drawings per §9
    this.eventMode = "none";
  }

  draw(width: number, height: number): void {
    if (this._gridType === "gridless" || width === this._width && height === this._height) {
      return;
    }

    this._width = width;
    this._height = height;
    this.clear();

    if (this._gridType === "square") {
      this.drawSquareGrid(width, height);
    } else if (this._gridType === "hex") {
      this.drawHexGrid(width, height);
    }
  }

  private drawSquareGrid(width: number, height: number): void {
    const { _gridSize: size, _gridColor: color, _gridAlpha: alpha } = this;

    this.setStrokeStyle({ width: 1, color, alpha });

    // Vertical lines
    for (let x = 0; x <= width; x += size) {
      this.moveTo(x, 0);
      this.lineTo(x, height);
    }

    // Horizontal lines
    for (let y = 0; y <= height; y += size) {
      this.moveTo(0, y);
      this.lineTo(width, y);
    }

    this.stroke();
  }

  private drawHexGrid(width: number, height: number): void {
    const { _gridSize: size, _gridColor: color, _gridAlpha: alpha } = this;
    const hexWidth = size;
    const hexHeight = size * Math.sqrt(3) / 2;

    this.setStrokeStyle({ width: 1, color, alpha });

    let row = 0;
    for (let y = 0; y < height; y += hexHeight) {
      const xOffset = (row % 2) * (hexWidth / 2);
      for (let x = xOffset; x < width; x += hexWidth) {
        this.drawHexagon(x, y, size / 2);
      }
      row++;
    }

    this.stroke();
  }

  private drawHexagon(x: number, y: number, radius: number): void {
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i;
      const px = x + radius * Math.cos(angle);
      const py = y + radius * Math.sin(angle);

      if (i === 0) {
        this.moveTo(px, py);
      } else {
        this.lineTo(px, py);
      }
    }
    this.closePath();
  }

  resize(width: number, height: number): void {
    this.draw(width, height);
  }
}
