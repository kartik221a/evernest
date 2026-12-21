import { BaseRegionScene, type RegionConfig } from './BaseRegionScene.js';

const cfg: RegionConfig = {
  id: 'valley',
  width: 1100,
  groundY: 545,
  platforms: [{ x: 300, y: 390, w: 170 }, { x: 620, y: 340, w: 170 }],
  spots: [{ id: 'valley_duet', kind: 'valley_switches', x: 500, label: 'Press the twin switch' }],
  doors: [{ to: 'seaside', x: 1050, label: 'To the Seaside' }, { to: 'forest', x: 50, label: 'Back to the Forest' }],
};

export class ValleyScene extends BaseRegionScene {
  constructor() {
    super(cfg);
  }
}
