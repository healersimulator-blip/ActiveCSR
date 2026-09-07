import { Container, RenderTexture, Graphics, Point } from 'pixi.js';
import type { Scene, LightDoc, TokenDoc } from '../../core/types';

export interface LightSource {
  id: string;
  x: number;
  y: number;
  dim: number;      // Dim light radius
  bright: number;   // Bright light radius
  color: number;    // Light color as RGB hex
  angle: number;    // Emission angle (360 = full circle)
  rotation: number; // Rotation of the emission cone
  alpha: number;    // Light opacity
  animation?: {
    type: 'none' | 'pulse' | 'flicker' | 'wave' | 'sunburst' | 'emanation' | 'ghostly' | 'dome' | 'radial' | 'toroidal' | 'random';
    speed: number;
    intensity: number;
  };
}

export class LightingLayer extends Container {
  private lightingTexture: RenderTexture;
  private darknessLevel: number = 1.0;
  private ambientColor: number = 0x000000;
  private lights: LightSource[] = [];
  private lightGraphics: Graphics;
  private darknessGraphics: Graphics;
  private tokenVisionMask: Graphics;

  constructor() {
    super();
    this.lightingTexture = RenderTexture.create({ width: 2048, height: 2048 });
    this.lightGraphics = new Graphics();
    this.darknessGraphics = new Graphics();
    this.tokenVisionMask = new Graphics();
    
    this.addChild(this.lightGraphics);
    this.addChild(this.darknessGraphics);
  }

  public initialize(scene: Scene): void {
    this.lights = [];
    
    // Initialize ambient darkness from scene
    if (scene.flags?.core?.darkness !== undefined) {
      this.setDarkness(scene.flags.core.darkness);
    }

    // Add ambient light sources from scene
    if (scene.lights && Array.isArray(scene.lights)) {
      for (const lightDoc of scene.lights) {
        this.addLight(lightDoc);
      }
    }

    this.render();
  }

  public setDarkness(level: number): void {
    this.darknessLevel = Math.max(0, Math.min(1, level));
    this.render();
  }

  public setAmbientColor(color: number): void {
    this.ambientColor = color;
    this.render();
  }

  public addLight(lightDoc: LightDoc | Partial<LightSource>): void {
    const light: LightSource = {
      id: lightDoc.id || `light-${Date.now()}-${Math.random()}`,
      x: lightDoc.x ?? 0,
      y: lightDoc.y ?? 0,
      dim: lightDoc.dim ?? 60,
      bright: lightDoc.bright ?? 30,
      color: lightDoc.color ?? 0xffffff,
      angle: lightDoc.angle ?? 360,
      rotation: lightDoc.rotation ?? 0,
      alpha: lightDoc.alpha ?? 1,
      animation: lightDoc.animation,
    };

    this.lights.push(light);
    this.render();
  }

  public removeLight(lightId: string): void {
    const index = this.lights.findIndex(l => l.id === lightId);
    if (index !== -1) {
      this.lights.splice(index, 1);
      this.render();
    }
  }

  public updateLight(lightId: string, updates: Partial<LightSource>): void {
    const light = this.lights.find(l => l.id === lightId);
    if (light) {
      Object.assign(light, updates);
      this.render();
    }
  }

  public addTokenVision(token: TokenDoc): void {
    // Token vision creates a circular mask at token position
    const visionRadius = token.vision?.dim ?? 60;
    
    this.tokenVisionMask.clear();
    this.tokenVisionMask.beginPath();
    this.tokenVisionMask.arc(token.x ?? 0, token.y ?? 0, visionRadius, 0, Math.PI * 2);
    this.tokenVisionMask.setFillStyle({ color: 0xffffff, alpha: 1 });
    this.tokenVisionMask.fillPath();
  }

  public clearTokenVision(): void {
    this.tokenVisionMask.clear();
  }

  private render(): void {
    this.lightGraphics.clear();
    this.darknessGraphics.clear();

    // Draw darkness overlay
    if (this.darknessLevel > 0) {
      this.darknessGraphics.rect(0, 0, 2048, 2048);
      this.darknessGraphics.setFillStyle({ 
        color: this.ambientColor, 
        alpha: this.darknessLevel 
      });
      this.darknessGraphics.fillPath();
    }

    // Draw all lights with additive blending
    for (const light of this.lights) {
      this.drawLight(light);
    }

    // Apply token vision mask if present
    if (!this.tokenVisionMask.isEmpty()) {
      this.tokenVisionMask.blendMode = 'destination-in';
    }
  }

  private drawLight(light: LightSource): void {
    const { x, y, dim, bright, color, angle, rotation, alpha } = light;

    // Full 360° light
    if (angle >= 360) {
      // Bright core
      if (bright > 0) {
        this.lightGraphics.beginPath();
        this.lightGraphics.circle(x, y, bright);
        this.lightGraphics.setFillStyle({ 
          color, 
          alpha: alpha * (1 - this.darknessLevel) 
        });
        this.lightGraphics.fillPath();
      }

      // Dim outer ring
      if (dim > bright) {
        this.lightGraphics.beginPath();
        this.lightGraphics.arc(x, y, dim, 0, Math.PI * 2);
        this.lightGraphics.setStrokeStyle({ 
          width: dim - bright, 
          color, 
          alpha: alpha * 0.5 * (1 - this.darknessLevel) 
        });
        this.lightGraphics.strokePath();
      }
    } else {
      // Cone light
      const halfAngle = (angle * Math.PI / 180) / 2;
      const startAngle = rotation - halfAngle;
      const endAngle = rotation + halfAngle;

      this.lightGraphics.beginPath();
      this.lightGraphics.moveTo(x, y);
      this.lightGraphics.arc(x, y, dim, startAngle, endAngle);
      this.lightGraphics.closePath();
      this.lightGraphics.setFillStyle({ 
        color, 
        alpha: alpha * (1 - this.darknessLevel) 
      });
      this.lightGraphics.fillPath();
    }
  }

  public getLightAtPoint(x: number, y: number): number {
    // Calculate total illumination at a point from all lights
    let illumination = 0;

    for (const light of this.lights) {
      const dx = x - light.x;
      const dy = y - light.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance <= light.dim) {
        if (distance <= light.bright) {
          illumination += light.alpha;
        } else {
          // Falloff in dim region
          const falloff = (light.dim - distance) / (light.dim - light.bright);
          illumination += light.alpha * falloff * 0.5;
        }
      }
    }

    return Math.min(1, illumination);
  }

  public resize(width: number, height: number): void {
    this.lightingTexture.resize(width, height);
    this.darknessGraphics.clear();
    this.darknessGraphics.rect(0, 0, width, height);
  }
}
