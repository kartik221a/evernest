import { bus, EV } from '../net/bus.js';
import type { RegionId } from '@evernest/shared';

/** Bridges React UI intents into Phaser scene actions. */
export function wirePhaserBridge(game: Phaser.Game) {
  bus.on(EV.START_GAME, (msg: { region: RegionId }) => {
    game.scene.stop('menu');
    for (const r of ['garden', 'home', 'forest', 'valley', 'seaside', 'snow']) {
      game.scene.stop(`region:${r}`);
    }
    game.scene.start(`region:${msg.region || 'garden'}`);
  });

  bus.on('ph:to_menu', () => {
    for (const r of ['garden', 'home', 'forest', 'valley', 'seaside', 'snow']) {
      game.scene.stop(`region:${r}`);
    }
    game.scene.start('menu');
  });
}
