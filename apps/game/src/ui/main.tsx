import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { startPhaser } from '../main.js';
import { wirePhaserBridge } from './bridge.js';
import { App } from './App.js';
import { bus } from '../net/bus.js';
import { store } from '../net/gameClient.js';

const game = startPhaser();
wirePhaserBridge(game);

// Debug/testing hook — only exposed when explicitly requested via ?debug
if (new URLSearchParams(window.location.search).has('debug')) {
  (window as unknown as Record<string, unknown>).__evernest = { bus, store, game };
}

const root = createRoot(document.getElementById('root')!);
root.render(<App />);
