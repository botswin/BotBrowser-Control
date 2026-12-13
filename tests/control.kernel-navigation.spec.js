const { test, expect } = require('@playwright/test');
const { _electron } = require('playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

let app;
let page;
let server;
let userDataDir;
let releaseRequests;
let failReleases;
const ARCH = process.arch === 'arm64' ? 'arm64' : 'x64';
const HOST_SUFFIX = { win32: `_win_${ARCH}.7z`, darwin: `_mac_${ARCH}.dmg` }[process.platform] || `_${ARCH}.deb`;
const ASSET_NAMES = ['win_x64.7z', 'mac_arm64.dmg', 'mac_x64.dmg', 'x64.deb', 'arm64.deb']
  .map(suffix => `botbrowser_20260901_151.0.0.1_${suffix}`);
const asset = (name, id) => ({ id, name, size: 1, browser_download_url: `https://example.com/${name}` });
test.beforeEach(async () => {
  releaseRequests = 0;
  failReleases = false;
  server = http.createServer((request, response) => {
    if (request.url === '/repos/botswin/BotBrowser/releases') {
      releaseRequests++;
      response.writeHead(failReleases ? 503 : 200, { 'content-type': 'application/json' });
      response.end(failReleases ? '{}' : JSON.stringify([{
        id: 1, tag_name: 'v151.0.0.1', name: 'Fixture kernel', prerelease: false,
        published_at: '2026-09-01T00:00:00Z', assets: ASSET_NAMES.map(asset),
      }, {
        id: 2, tag_name: 'v152.0.0.1', name: 'Other platforms only', prerelease: false,
        published_at: '2026-09-02T00:00:00Z', assets: ASSET_NAMES.filter(name => !name.endsWith(HOST_SUFFIX)).map(asset),
      }]));
      return;
    }
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end('{}');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'control-kernel-nav-'));
  app = await _electron.launch({
    args: ['.'], cwd: process.cwd(),
    env: { ...process.env, BOTBROWSER_TEST_USER_DATA_DIR: userDataDir,
      BOTBROWSER_TEST_RELEASES_API_BASE: `http://127.0.0.1:${server.address().port}` },
  });
  page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await expect(page.locator('h1.view-title')).toHaveText('Profiles');
});

test.afterEach(async () => {
  try { if (app) await app.close(); } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (userDataDir) fs.rmSync(userDataDir, { recursive: true, force: true });
  }
});

test('Kernels is independent from Settings and refreshes on each entry', async () => {
  await page.locator('#nav-settings').click();
  await expect(page.locator('#kernel-manager-card')).toHaveCount(0);
  await page.locator('#nav-kernels').click();
  await expect(page.locator('h1.view-title')).toHaveText('Kernels');
  await expect(page.locator('.kernel-version-tag')).toContainText(['v151.0.0.1']);
  expect(releaseRequests).toBe(1);

  failReleases = true;
  await page.locator('#nav-settings').click();
  await page.locator('#nav-kernels').click();
  await expect(page.getByRole('alert')).toContainText('Could not refresh kernel releases. Check your connection and retry.');
  await expect(page.locator('.kernel-version-tag')).toContainText(['v151.0.0.1']);
  expect(releaseRequests).toBe(2);
});
test('Kernels lists only releases and assets installable on this system', async () => {
  await page.locator('#nav-kernels').click();
  await expect(page.locator('.kernel-release-row .kernel-version-tag')).toHaveText(['v151.0.0.1']);
  await expect(page.locator('.kernel-asset-name')).toHaveText(ASSET_NAMES.filter(name => name.endsWith(HOST_SUFFIX)));
});