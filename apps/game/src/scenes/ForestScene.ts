import { BaseRegionScene, type RegionConfig } from './BaseRegionScene.js';

const cfg: RegionConfig = {
  id: 'forest',
  width: 1060,
  groundY: 540,
  platforms: [{ x: 380, y: 400, w: 160 }, { x: 640, y: 330, w: 150 }, { x: 880, y: 390, w: 140 }],
  doors: [{ to: 'valley', x: 1010, label: 'To Mushroom Valley' }, { to: 'garden', x: 60, label: 'Back to Our Garden' }],
};

export class ForestScene extends BaseRegionScene {
  constructor() {
    super(cfg);
  }
}
