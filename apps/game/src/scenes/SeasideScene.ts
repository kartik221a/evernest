import { BaseRegionScene, type RegionConfig } from './BaseRegionScene.js';

const cfg: RegionConfig = {
  id: 'seaside',
  width: 1100,
  groundY: 545,
  platforms: [{ x: 760, y: 400, w: 180 }],
  spots: [{ id: 'sunset_hill', kind: 'sunset_hill', x: 880, label: 'Watch the sunset together' }],
  doors: [{ to: 'snow', x: 1050, label: 'To the Snowy Peaks' }, { to: 'valley', x: 50, label: 'Back to the Valley' }],
};

export class SeasideScene extends BaseRegionScene {
  constructor() {
    super(cfg);
  }
}
