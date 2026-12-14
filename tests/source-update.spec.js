const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { getSourceInstall, updateSourceInstall } = require('../src/main/source-update');

const OLD = 'a'.repeat(40);
const NEW = 'b'.repeat(40);

test('source install is detected by its recorded commit', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'control-source-'));
  const exe = path.join(dir, 'BotBrowser-Control', 'dist', 'win-unpacked', 'BotBrowser Control.exe');
  try {
    expect(getSourceInstall(exe)).toBeNull();
    fs.writeFileSync(path.join(dir, 'source-commit'), OLD);
    expect(getSourceInstall(exe)).toEqual({ dir, commit: OLD });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('source install rebuilds only when main has moved', async () => {
  const spawned = [];
  const spawnProcess = (command, args, options) => { spawned.push({ command, args, options }); return { unref() {} }; };
  const reply = (statusCode, sha) => async () => ({ statusCode, body: JSON.stringify({ sha }) });
  const install = { dir: 'C:\\control', commit: OLD };

  await expect(updateSourceInstall(install, reply(200, OLD), spawnProcess)).resolves.toBe(false);
  await expect(updateSourceInstall(install, reply(403, NEW), spawnProcess)).resolves.toBe(false);
  expect(spawned).toHaveLength(0);
  await expect(updateSourceInstall(install, reply(200, NEW), spawnProcess)).resolves.toBe(true);
  expect(spawned[0].command).toBe('cmd.exe');
  expect(spawned[0].options).toMatchObject({ windowsVerbatimArguments: true, env: { CONTROL_INSTALL_DIR: install.dir, CONTROL_SOURCE_UPDATE: '1' } });
});
