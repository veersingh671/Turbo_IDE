const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const ideDir = path.join(rootDir, 'ide');
const electronEntry = path.join(ideDir, 'electron', 'main.cjs');
let electronExecutable;

try {
  electronExecutable = require(path.join(ideDir, 'node_modules', 'electron'));
} catch {
  electronExecutable = null;
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h') || args.length === 0) {
  console.log('Aether Studio IDE');
  console.log('');
  console.log('Usage:');
  console.log('  aether install            Add Aether command to Windows user PATH');
  console.log('  aether .                 Open current folder as a project');
  console.log('  aether <folder>          Open a project folder');
  console.log('  aether <file>            Open a file in the IDE');
  console.log('  aether --help            Show this help');
  process.exit(0);
}

if (args.includes('install')) {
  const binDir = __dirname;
  if (process.platform !== 'win32') {
    console.error('Automatic PATH installation is currently available on Windows.');
    process.exit(1);
  }

  try {
    const currentUserPath = execFileSync(
      'reg',
      ['query', 'HKCU\\Environment', '/v', 'Path'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    );
    const match = currentUserPath.match(/Path\s+REG_(?:EXPAND_)?SZ\s+(.*)/i);
    const existing = match ? match[1].trim() : '';
    const entries = existing.split(';').filter(Boolean);
    if (!entries.some((entry) => entry.replace(/"/g, '').toLowerCase() === binDir.toLowerCase())) {
      entries.push(binDir);
    }
    execFileSync(
      'reg',
      ['add', 'HKCU\\Environment', '/v', 'Path', '/t', 'REG_EXPAND_SZ', '/d', entries.join(';'), '/f'],
      { stdio: 'ignore' }
    );
    process.env.PATH = `${binDir};${process.env.PATH || ''}`;
    console.log(`Aether CLI installed. "${binDir}" was added to your user PATH.`);
    console.log('Open a new terminal, then run: aether .');
  } catch (error) {
    console.error(`Could not update PATH: ${error.message}`);
    process.exit(1);
  }
  process.exit(0);
}

if (!fs.existsSync(electronEntry)) {
  console.error(`Aether IDE entry was not found: ${electronEntry}`);
  process.exit(1);
}

if (!electronExecutable) {
  console.error('Electron dependencies are missing. Run "npm install" inside the ide folder.');
  process.exit(1);
}

const targetArg = args.find((arg) => !arg.startsWith('-')) || '.';
const target = path.resolve(process.cwd(), targetArg);

if (!fs.existsSync(target)) {
  console.error(`Path does not exist: ${target}`);
  process.exit(1);
}

const child = spawn(
  electronExecutable,
  [electronEntry, `--aether-open=${target}`],
  {
    cwd: ideDir,
    detached: false,
    stdio: 'ignore',
    windowsHide: false,
  }
);

child.on('error', (error) => {
  console.error(`Could not start Aether Studio: ${error.message}`);
  process.exit(1);
});
