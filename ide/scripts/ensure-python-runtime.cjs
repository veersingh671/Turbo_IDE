const fs = require('node:fs');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const RUNTIME_DIR = path.resolve(__dirname, '../build/runtime');
const PYTHON_EXE = path.join(RUNTIME_DIR, 'python', 'python.exe');

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { 'User-Agent': 'Turbo-IDE-Packager/1.2.0', Accept: 'application/vnd.github+json' } },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          resolve(fetchJson(res.headers.location));
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode} querying ${url}`));
          return;
        }
        let body = '';
        res.on('data', (d) => { body += d.toString('utf8'); });
        res.on('end', () => {
          try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
        });
      }
    );
    req.setTimeout(30000, () => req.destroy(new Error(`Timeout fetching ${url}`)));
    req.on('error', reject);
  });
}

function downloadFile(url, destPath, redirects = 6) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'Turbo-IDE-Packager/1.2.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        res.resume();
        resolve(downloadFile(new URL(res.headers.location, url).toString(), destPath, redirects - 1));
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode} downloading ${url}`));
        return;
      }
      const out = fs.createWriteStream(destPath);
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve(destPath)));
      out.on('error', (err) => out.close(() => reject(err)));
      res.on('error', reject);
    });
    req.setTimeout(120000, () => req.destroy(new Error(`Timeout downloading ${url}`)));
    req.on('error', reject);
  });
}

async function ensurePyserial() {
  try {
    execFileSync(PYTHON_EXE, ['-c', 'import serial'], { stdio: 'ignore', windowsHide: true });
    return;
  } catch {
    console.log('[runtime] Installing pyserial into bundled portable Python...');
    execFileSync(PYTHON_EXE, ['-m', 'pip', 'install', '--no-warn-script-location', 'pyserial'], {
      stdio: 'inherit',
      windowsHide: true,
    });
  }
}

async function main() {
  if (fs.existsSync(PYTHON_EXE)) {
    await ensurePyserial();
    console.log(`[runtime] Portable Python + pyserial ready at ${PYTHON_EXE}`);
    return;
  }

  console.log('[runtime] Querying astral-sh/python-build-standalone latest release...');
  const release = await fetchJson('https://api.github.com/repos/astral-sh/python-build-standalone/releases/latest');
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const targetArch = process.arch === 'arm64' ? 'aarch64-pc-windows-msvc' : 'x86_64-pc-windows-msvc';
  const match =
    assets.find((a) =>
      /cpython-3\.11\.\d+\+/.test(a.name) &&
      a.name.includes(targetArch) &&
      a.name.endsWith('-install_only_stripped.tar.gz')
    ) ||
    assets.find((a) =>
      /cpython-3\.11\.\d+\+/.test(a.name) &&
      a.name.includes(targetArch) &&
      a.name.endsWith('-install_only.tar.gz')
    );

  if (!match) {
    throw new Error(`No suitable Python 3.11 Windows archive found in release ${release.tag_name}`);
  }

  const tmpTar = path.join(os.tmpdir(), match.name);
  fs.mkdirSync(RUNTIME_DIR, { recursive: true });
  try {
    console.log(`[runtime] Downloading ${match.name} (${(match.size / 1048576).toFixed(1)} MB)...`);
    await downloadFile(match.browser_download_url, tmpTar);
    console.log('[runtime] Extracting standalone Python into build/runtime/python...');
    execFileSync('tar', ['-xzf', tmpTar, '-C', RUNTIME_DIR], { stdio: 'inherit', windowsHide: true });

    // Prune optional GUI/test folders to keep installer lean while preserving venv/pip/ssl
    for (const rel of ['python/Lib/test', 'python/Lib/tkinter', 'python/Lib/idlelib', 'python/Lib/ensurepip/_bundled']) {
      // Keep ensurepip/_bundled for offline venv creation! Only drop test/tkinter/idlelib.
      if (rel.endsWith('_bundled')) continue;
      fs.rmSync(path.join(RUNTIME_DIR, rel), { recursive: true, force: true });
    }

    if (!fs.existsSync(PYTHON_EXE)) {
      throw new Error('Extraction completed, but python/python.exe not found');
    }
    const ver = execFileSync(PYTHON_EXE, ['-c', 'import sys, venv, ssl; print(sys.version.split()[0])'], {
      encoding: 'utf8',
      windowsHide: true,
    }).trim();
    await ensurePyserial();
    console.log(`[runtime] Bundled portable Python ${ver} ready (venv + ssl + pyserial verified).`);
  } finally {
    fs.rmSync(tmpTar, { force: true });
  }
}

main().catch((err) => {
  console.error('[runtime] Failed:', err.message);
  process.exit(1);
});
