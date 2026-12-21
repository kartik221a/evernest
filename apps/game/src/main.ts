import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { GardenScene } from './scenes/GardenScene.js';
import { HomeScene } from './scenes/HomeScene.js';
import { ForestScene } from './scenes/ForestScene.js';
import { ValleyScene } from './scenes/ValleyScene.js';
import { SeasideScene } from './scenes/SeasideScene.js';
import { SnowScene } from './scenes/SnowScene.js';
import { audio } from './audio/engine.js';

function createGameRoot(): string {
  const el = document.createElement('div');
  el.id = 'game-root';
  document.body.appendChild(el);
  return 'game-root';
}

export function startPhaser(): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: createGameRoot(),
    backgroundColor: '#aee3ff',
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    physics: {
      default: 'arcade',
      arcade: { gravity: { x: 0, y: 1300 }, debug: false },
    },
    render: { antialias: true, roundPixels: true },
    scene: [BootScene, MenuScene, GardenScene, HomeScene, ForestScene, ValleyScene, SeasideScene, SnowScene],
  });

  // browsers require a gesture before audio starts
  const unlock = () => {
    audio.resume();
    audio.startMusic();
    window.removeEventListener('pointerdown', unlock);
  };
  window.addEventListener('pointerdown', unlock);

  return game;
}
