import { app, refresh, selectObject } from '../app';
import { openPhone } from './panels/pager';

export function closeSheets() {
  app.sheet = undefined;
  app.buildOpen = app.logOpen = app.auctionOpen = false;
  app.report = undefined;
  app.phoneView = null;
  selectObject(null);
}

export function toggleSheet(name: NonNullable<typeof app.sheet> | 'build' | 'phone') {
  const close = name === 'build' ? app.buildOpen : name === 'phone' ? !!app.phoneView : name === app.sheet;
  closeSheets();
  if (!close) {
    if (name === 'build') app.buildOpen = true;
    else if (name === 'phone') return openPhone();
    else app.sheet = name;
  }
  refresh();
}

export function toggleReport(report: typeof app.report) {
  if (app.mobile && report && app.sheet !== 'stats') {
    selectObject(null);
    app.sheet = 'stats';
  }
  app.report = app.report === report ? undefined : report;
  app.auctionOpen = false;
  refresh();
}
