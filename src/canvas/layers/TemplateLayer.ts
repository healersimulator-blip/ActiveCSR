import { Container, Graphics } from 'pixi.js';
import type { Scene, TemplateDoc } from '../../core/types';

export type TemplateType = 'circle' | 'cone' | 'rect' | 'ray';

export interface TemplateShape {
  id: string;
  type: TemplateType;
  x: number;
  y: number;
  rotation: number;
  size: number;      // Radius for circle, width for rect, length for ray/cone
  width?: number;    // Width for rect, arc angle for cone (degrees)
  direction?: { x: number; y: number }; // For ray
}

export class TemplateLayer extends Container {
  private templates: TemplateShape[] = [];
  private templateGraphics: Graphics;

  constructor() {
    super();
    this.templateGraphics = new Graphics();
    this.addChild(this.templateGraphics);
  }

  public initialize(scene: Scene): void {
    this.templates = [];
    
    if (scene.templates && Array.isArray(scene.templates)) {
      for (const templateDoc of scene.templates) {
        this.addTemplate(templateDoc);
      }
    }

    this.render();
  }

  public addTemplate(templateDoc: TemplateDoc | Partial<TemplateShape>): void {
    const template: TemplateShape = {
      id: templateDoc.id || `template-${Date.now()}`,
      type: (templateDoc.t as TemplateType) || 'circle',
      x: templateDoc.x ?? 0,
      y: templateDoc.y ?? 0,
      rotation: templateDoc.rotation ?? 0,
      size: templateDoc.size ?? 100,
      width: templateDoc.width,
      direction: templateDoc.direction,
    };

    this.templates.push(template);
    this.render();
  }

  public removeTemplate(templateId: string): void {
    const index = this.templates.findIndex(t => t.id === templateId);
    if (index !== -1) {
      this.templates.splice(index, 1);
      this.render();
    }
  }

  public updateTemplate(templateId: string, updates: Partial<TemplateShape>): void {
    const template = this.templates.find(t => t.id === templateId);
    if (template) {
      Object.assign(template, updates);
      this.render();
    }
  }

  private render(): void {
    this.templateGraphics.clear();

    for (const template of this.templates) {
      this.drawTemplate(template);
    }
  }

  private drawTemplate(template: TemplateShape): void {
    const { type, x, y, rotation, size, width } = template;

    this.templateGraphics.save();
    this.templateGraphics.translate(x, y);
    this.templateGraphics.rotate(rotation);

    switch (type) {
      case 'circle':
        this.templateGraphics.beginPath();
        this.templateGraphics.arc(0, 0, size, 0, Math.PI * 2);
        this.templateGraphics.closePath();
        break;

      case 'rect':
        const w = width || size;
        this.templateGraphics.rect(-w / 2, -size / 2, w, size);
        break;

      case 'cone':
        const arcAngle = ((width ?? 90) * Math.PI) / 180;
        this.templateGraphics.moveTo(0, 0);
        this.templateGraphics.arc(0, 0, size, -arcAngle / 2, arcAngle / 2);
        this.templateGraphics.closePath();
        break;

      case 'ray':
        const rayWidth = width || 10;
        this.templateGraphics.rect(0, -rayWidth / 2, size, rayWidth);
        break;
    }

    // Apply template styling
    const colors: Record<TemplateType, number> = {
      circle: 0x0088ff,
      cone: 0xff8800,
      rect: 0x00ff88,
      ray: 0xff0088,
    };

    this.templateGraphics.setStrokeStyle({ width: 3, color: colors[type] || 0xffffff, alpha: 0.8 });
    this.templateGraphics.setFillStyle({ color: colors[type] || 0xffffff, alpha: 0.3 });
    this.templateGraphics.fillPath();
    this.templateGraphics.strokePath();

    // Draw distance label
    this.templateGraphics.restore();
    this.templateGraphics.fillText(`${size}`, x + 5, y - 5, {
      fontSize: 14,
      fill: 0xffffff,
      stroke: 0x000000,
      strokeThickness: 3,
    });
  }

  /**
   * Create template from drag interaction
   */
  public createFromDrag(type: TemplateType, startX: number, startY: number, endX: number, endY: number): TemplateShape {
    const dx = endX - startX;
    const dy = endY - startY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const rotation = Math.atan2(dy, dx);

    let template: TemplateShape;

    switch (type) {
      case 'circle':
        template = {
          id: `template-${Date.now()}`,
          type: 'circle',
          x: startX,
          y: startY,
          rotation: 0,
          size: distance,
        };
        break;

      case 'rect':
        template = {
          id: `template-${Date.now()}`,
          type: 'rect',
          x: (startX + endX) / 2,
          y: (startY + endY) / 2,
          rotation,
          size: distance,
          width: 40,
        };
        break;

      case 'cone':
        template = {
          id: `template-${Date.now()}`,
          type: 'cone',
          x: startX,
          y: startY,
          rotation,
          size: distance,
          width: 90,
        };
        break;

      case 'ray':
        template = {
          id: `template-${Date.now()}`,
          type: 'ray',
          x: startX,
          y: startY,
          rotation,
          size: distance,
          width: 10,
          direction: { x: dx / distance, y: dy / distance },
        };
        break;
    }

    this.addTemplate(template);
    return template;
  }

  /**
   * Get templates at a point
   */
  public getTemplatesAtPoint(x: number, y: number): TemplateShape[] {
    return this.templates.filter(template => {
      const dx = x - template.x;
      const dy = y - template.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      switch (template.type) {
        case 'circle':
          return distance <= template.size;
        case 'rect':
        case 'cone':
        case 'ray':
          // Simplified bounding box check
          return distance <= template.size;
      }
    });
  }
}
