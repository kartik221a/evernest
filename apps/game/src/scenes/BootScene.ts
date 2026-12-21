import Phaser from 'phaser';
import { generateTextures } from '../art/textures.js';
import { GardenScene } from './GardenScene.js';
import { HomeScene } from './HomeScene.js';
import { ForestScene } from './ForestScene.js';
import { ValleyScene } from './ValleyScene.js';
import { SeasideScene } from './SeasideScene.js';
import { SnowScene } from './SnowScene.js';
import { MenuScene } from './MenuScene.js';

export const REGION_SCENE_KEYS = {
  garden: 'region:garden',
  home: 'region:home',
  forest: 'region:forest',
  valley: 'region:valley',
  seaside: 'region:seaside',
  snow: 'region:snow',
} as const;

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'boot' });
  }

  preload(): void {
    generateTextures(this);
    // Illustrated backdrops are optional — scenes gracefully fall back to
    // procedural skies when these files are absent.
    for (const key of ['menu', 'garden', 'home', 'forest', 'valley', 'seaside', 'snow']) {
      this.load.image(`bg_${key}`, `bg/${key}.jpg`);
    }
    this.load.on('loaderror', () => {
      /* missing backdrop is fine */
    });
  }

  create(): void {
    this.scene.start('menu');
  }
}
