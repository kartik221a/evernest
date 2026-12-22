import { BaseRegionScene, type RegionConfig } from './BaseRegionScene.js';

const cfg: RegionConfig = {
  id: 'garden',
  width: 1080,
  groundY: 520,
  platforms: [{ x: 160, y: 380, w: 180 }, { x: 760, y: 350, w: 200 }],
  spots: [
    { id: 'garden_picnic', kind: 'picnic', x: 540, label: 'Have a picnic' },
    { id: 'garden_bed', kind: 'garden_bed', x: 720, label: 'Plant the flower bed' },
  ],
  doors: [{ to: 'home', x: 1000, label: 'Enter Our Cottage' }],
};

export class GardenScene extends BaseRegionScene {
  constructor() {
    super(cfg);
  }
}
