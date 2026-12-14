// Source installs (setup-windows-source.ps1) follow the main branch instead of GitHub Releases.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const COMMIT_API = 'https://api.github.com/repos/botswin/BotBrowser-Control/commits/main';

// <install>\BotBrowser-Control\dist\win-unpacked\BotBrowser Control.exe
function getSourceInstall(execPath) {
  const dir = path.resolve(execPath, '../../../..');
  try {
    return { dir, commit: fs.readFileSync(path.join(dir, 'source-commit'), 'utf8').trim() };
  } catch {
    return null;
  }
}

// Starts a detached rebuild when main has moved. The script swaps it in after Control closes.
async function updateSourceInstall(install, httpsGet, spawnProcess = spawn) {
  const response = await httpsGet(COMMIT_API);
  if (response.statusCode !== 200) return false;
  const { sha } = JSON.parse(response.body);
  if (!/^[0-9a-f]{40}$/.test(sha) || sha === install.commit) return false;
  const script = path.join(install.dir, 'BotBrowser-Control', 'setup-windows-source.ps1');
  // A detached PowerShell never runs its script on Windows; `start` launches one that outlives Control.
  spawnProcess('cmd.exe', ['/d', '/c', `start "" /min powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${script}"`], {
    cwd: os.tmpdir(),
    stdio: 'ignore',
    windowsHide: true,
    windowsVerbatimArguments: true,
    env: { ...process.env, CONTROL_INSTALL_DIR: install.dir, CONTROL_SOURCE_UPDATE: '1' },
  }).unref();
  return true;
}

module.exports = { getSourceInstall, updateSourceInstall };
