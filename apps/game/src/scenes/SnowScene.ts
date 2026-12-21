import { BaseRegionScene, type RegionConfig } from './BaseRegionScene.js';

const cfg: RegionConfig = {
  id: 'snow',
  width: 1100,
  groundY: 540,
  platforms: [{ x: 340, y: 400, w: 160 }, { x: 700, y: 350, w: 180 }],
  spots: [{ id: 'peak_stargaze', kind: 'stargaze_peak', x: 560, label: 'Stargaze together' }],
  doors: [{ to: 'seaside', x: 50, label: 'Back to the Seaside' }],
};

export class SnowScene extends BaseRegionScene {
  constructor() {
    super(cfg);
  }
}
