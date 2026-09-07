import { Container, Graphics } from 'pixi.js';
import type { Scene, DrawingDoc } from '../../core/types';

export type DrawingType = 'r' | 'e' | 't' | 'p'; // rectangle, ellipse, text, polygon

export interface DrawingShape {
  id: string;
  type: DrawingType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  fill?: number;
  fillAlpha?: number;
  stroke?: number;
  strokeAlpha?: number;
  strokeWidth?: number;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  points?: Array<{ x: number; y: number }>; // For polygons and freehand
}

export class DrawingLayer extends Container {
  private drawings: DrawingShape[] = [];
  private drawingGraphics: Graphics;

  constructor() {
    super();
    this.drawingGraphics = new Graphics();
    this.addChild(this.drawingGraphics);
  }

  public initialize(scene: Scene): void {
    this.drawings = [];
    
    if (scene.drawings && Array.isArray(scene.drawings)) {
      for (const drawingDoc of scene.drawings) {
        this.addDrawing(drawingDoc);
      }
    }

    this.render();
  }

  public addDrawing(drawingDoc: DrawingDoc | Partial<DrawingShape>): void {
    const drawing: DrawingShape = {
      id: drawingDoc.id || `drawing-${Date.now()}`,
      type: (drawingDoc.type as DrawingType) || 'r',
      x: drawingDoc.x ?? 0,
      y: drawingDoc.y ?? 0,
      width: drawingDoc.width ?? 100,
      height: drawingDoc.height ?? 100,
      rotation: drawingDoc.rotation ?? 0,
      fill: drawingDoc.fill?.color,
      fillAlpha: drawingDoc.fill?.alpha ?? 0.5,
      stroke: drawingDoc.stroke?.color,
      strokeAlpha: drawingDoc.stroke?.alpha ?? 1,
      strokeWidth: drawingDoc.stroke?.width ?? 2,
      text: drawingDoc.text,
      fontSize: drawingDoc.fontSize ?? 24,
      fontFamily: drawingDoc.fontFamily ?? 'Arial',
      points: drawingDoc.points,
    };

    this.drawings.push(drawing);
    this.render();
  }

  public removeDrawing(drawingId: string): void {
    const index = this.drawings.findIndex(d => d.id === drawingId);
    if (index !== -1) {
      this.drawings.splice(index, 1);
      this.render();
    }
  }

  public updateDrawing(drawingId: string, updates: Partial<DrawingShape>): void {
    const drawing = this.drawings.find(d => d.id === drawingId);
    if (drawing) {
      Object.assign(drawing, updates);
      this.render();
    }
  }

  private render(): void {
    this.drawingGraphics.clear();

    for (const drawing of this.drawings) {
      this.drawDrawing(drawing);
    }
  }

  private drawDrawing(drawing: DrawingShape): void {
    const { type, x, y, width, height, rotation, fill, fillAlpha, stroke, strokeAlpha, strokeWidth, text, fontSize, fontFamily, points } = drawing;

    this.drawingGraphics.save();
    this.drawingGraphics.translate(x, y);
    this.drawingGraphics.rotate(rotation);

    const fillStyle = fill !== undefined ? { color: fill, alpha: fillAlpha ?? 0.5 } : undefined;
    const strokeStyle = stroke !== undefined ? { width: strokeWidth ?? 2, color: stroke, alpha: strokeAlpha ?? 1 } : undefined;

    switch (type) {
      case 'r': // Rectangle
        this.drawingGraphics.rect(0, 0, width, height);
        if (fillStyle) {
          this.drawingGraphics.setFillStyle(fillStyle);
          this.drawingGraphics.fillPath();
        }
        if (strokeStyle) {
          this.drawingGraphics.setStrokeStyle(strokeStyle);
          this.drawingGraphics.strokePath();
        }
        break;

      case 'e': // Ellipse
        this.drawingGraphics.beginPath();
        this.drawingGraphics.ellipse(width / 2, height / 2, width / 2, height / 2);
        this.drawingGraphics.closePath();
        if (fillStyle) {
          this.drawingGraphics.setFillStyle(fillStyle);
          this.drawingGraphics.fillPath();
        }
        if (strokeStyle) {
          this.drawingGraphics.setStrokeStyle(strokeStyle);
          this.drawingGraphics.strokePath();
        }
        break;

      case 't': // Text
        if (text) {
          this.drawingGraphics.fillText(text, 0, fontSize ?? 24, {
            fontSize: fontSize ?? 24,
            fontFamily: fontFamily ?? 'Arial',
            fill: fill !== undefined ? fill : 0xffffff,
            stroke: stroke !== undefined ? stroke : 0x000000,
            strokeThickness: strokeWidth ?? 0,
          });
        }
        break;

      case 'p': // Polygon/Freehand
        if (points && points.length > 0) {
          this.drawingGraphics.beginPath();
          this.drawingGraphics.moveTo(points[0].x - x, points[0].y - y);
          
          for (let i = 1; i < points.length; i++) {
            this.drawingGraphics.lineTo(points[i].x - x, points[i].y - y);
          }
          
          this.drawingGraphics.closePath();
          
          if (fillStyle) {
            this.drawingGraphics.setFillStyle(fillStyle);
            this.drawingGraphics.fillPath();
          }
          if (strokeStyle) {
            this.drawingGraphics.setStrokeStyle(strokeStyle);
            this.drawingGraphics.strokePath();
          }
        }
        break;
    }

    this.drawingGraphics.restore();
  }

  /**
   * Start creating a drawing from drag interaction
   */
  public startDrawing(type: DrawingType, startX: number, startY: number): DrawingShape {
    const drawing: DrawingShape = {
      id: `drawing-${Date.now()}`,
      type,
      x: startX,
      y: startY,
      width: 0,
      height: 0,
      rotation: 0,
      fill: 0x0088ff,
      fillAlpha: 0.3,
      stroke: 0x0088ff,
      strokeAlpha: 0.8,
      strokeWidth: 2,
      points: type === 'p' ? [{ x: startX, y: startY }] : undefined,
    };

    this.drawings.push(drawing);
    return drawing;
  }

  /**
   * Update drawing in progress
   */
  public updateDrawingInProgress(drawing: DrawingShape, currentX: number, currentY: number): void {
    if (drawing.type === 'p' && drawing.points) {
      // Freehand/polygon - add point
      drawing.points.push({ x: currentX, y: currentY });
    } else {
      // Rectangle/ellipse - update dimensions
      drawing.width = currentX - drawing.x;
      drawing.height = currentY - drawing.y;
    }

    this.render();
  }

  /**
   * Finish creating a drawing
   */
  public finishDrawing(drawing: DrawingShape): void {
    // Normalize negative widths
    if (drawing.width < 0) {
      drawing.x += drawing.width;
      drawing.width = Math.abs(drawing.width);
    }
    if (drawing.height < 0) {
      drawing.y += drawing.height;
      drawing.height = Math.abs(drawing.height);
    }

    this.render();
  }

  /**
   * Get drawings at a point
   */
  public getDrawingsAtPoint(x: number, y: number): DrawingShape[] {
    return this.drawings.filter(drawing => {
      if (drawing.type === 't') return false; // Text handled separately
      
      const dx = x - drawing.x;
      const dy = y - drawing.y;
      
      // Simple bounding box check (ignoring rotation)
      if (drawing.type === 'e') {
        // Ellipse check
        const rx = drawing.width / 2;
        const ry = drawing.height / 2;
        return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
      } else {
        // Rectangle/polygon check
        return Math.abs(dx) <= drawing.width / 2 && Math.abs(dy) <= drawing.height / 2;
      }
    });
  }
}
