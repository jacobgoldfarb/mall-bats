// Dev-only entry point. main.tsx imports this lazily behind __DEV_TOOLS__, so production builds never include it.
import { render } from 'preact';
import { app } from '../app';
import * as actions from './actions';
import * as autopilot from './autopilot';
import { DevPanel } from './DevPanel';
import { dev, startRuntime } from './runtime';
import * as snapshots from './snapshots';
import './devtools.css';

export function mountDevTools() {
  const root = document.createElement('div');
  root.id = 'devtools';
  document.body.appendChild(root);
  render(<DevPanel />, root);
  startRuntime();
  // Console access, e.g. __devtools.actions.warpToDay(__app.state, 56, 4)
  Object.assign(window, { __devtools: { actions, autopilot, snapshots, settings: dev, app } });
}
