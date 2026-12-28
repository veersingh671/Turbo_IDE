const { spawn, execFile } = require('child_process');
const util = require('util');
const path = require('path');
const fs = require('fs');
const os = require('os');
const ToolchainService = require('./toolchainService.cjs');

const execFileAsync = util.promisify(execFile);

class SerialService {
  constructor() {
    this.activeProc = null;
    this.activePort = null;
    this.activeBaud = null;
    this._listPortsPromise = null;
    this._portCache = null;
    this.pythonExe = this._resolvePython();
    this.workerScript = this._resolveWorkerScript();
  }

  _resolveWorkerScript() {
    const defaultPath = path.join(__dirname, 'serialWorker.py');
    if (defaultPath.includes('app.asar') && !defaultPath.includes('app.asar.unpacked')) {
      const unpackedPath = defaultPath.replace(/app\.asar([\\/])/i, 'app.asar.unpacked$1');
      if (fs.existsSync(unpackedPath)) return unpackedPath;
    }
    return defaultPath;
  }

  _resolvePython() {
    const resolved = ToolchainService.resolvePythonExecutable();
    if (resolved) return resolved;

    const pioHome = ToolchainService.getPioHomeDir();
    const pioPyWin = path.join(pioHome, 'penv', 'Scripts', 'python.exe');
    const pioPyUnix = path.join(pioHome, 'penv', 'bin', 'python');
    if (fs.existsSync(pioPyWin)) return pioPyWin;
    if (fs.existsSync(pioPyUnix)) return pioPyUnix;
    return process.platform === 'win32' ? 'python.exe' : 'python3';
  }

  getPythonExecutable() {
    const resolved = this._resolvePython();
    this.pythonExe = resolved;
    return resolved;
  }

  listPorts() {
    if (this._listPortsPromise) {
      return this._listPortsPromise;
    }

    this._listPortsPromise = this._scanPortsAsync().finally(() => {
      this._listPortsPromise = null;
    });
    return this._listPortsPromise;
  }

  isBluetoothPort(portInfo) {
    const label = `${portInfo?.description || ''} ${portInfo?.manufacturer || ''}`;
    return /bluetooth|bthmodem/i.test(label);
  }

  _sortPortsPreferUsb(ports) {
    return [...ports].sort((a, b) => {
      const aBt = this.isBluetoothPort(a) ? 1 : 0;
      const bBt = this.isBluetoothPort(b) ? 1 : 0;
      return aBt - bBt;
    });
  }

  async _scanRegistryPortsWin32() {
    try {
      const { stdout } = await execFileAsync(
        'reg',
        ['query', 'HKLM\\HARDWARE\\DEVICEMAP\\SERIALCOMM'],
        { windowsHide: true, encoding: 'utf8', timeout: 2000 }
      );
      const ports = [];
      const seen = new Set();
      for (const line of (stdout || '').split(/\r?\n/)) {
        const match = line.match(/^\s*(\S+)\s+REG_\w+\s+(COM\d+)/i);
        if (match) {
          const devName = match[1];
          const portName = match[2].toUpperCase();
          if (seen.has(portName)) continue;
          seen.add(portName);
          const isBt = /bthmodem|bluetooth/i.test(devName);
          ports.push({
            port: portName,
            description: isBt ? `Bluetooth Serial Link (${portName})` : `USB/Serial Device (${portName})`,
            manufacturer: isBt ? 'Bluetooth' : 'Generic',
          });
        }
      }
      return this._sortPortsPreferUsb(ports);
    } catch {
      return [];
    }
  }

  async _scanPortsAsync() {
    let regPorts = null;
    let signature = '';

    // 1. On Windows, check the lightweight registry map first so idle 3s polling avoids spawning Python repeatedly
    if (process.platform === 'win32') {
      regPorts = await this._scanRegistryPortsWin32();
      if (regPorts.length === 0) {
        this._portCache = { signature: '', ports: [], timestamp: Date.now() };
        return [];
      }
      signature = regPorts.map((p) => p.port).sort().join('|');
      if (
        this._portCache &&
        this._portCache.signature === signature &&
        Date.now() - this._portCache.timestamp < 60000
      ) {
        return this._portCache.ports;
      }
    }

    // 2. Try python pyserial list_ports asynchronously for rich USB device metadata
    try {
      const code = "import serial.tools.list_ports as lp, json; print(json.dumps([{'port': p.device, 'description': p.description, 'manufacturer': p.manufacturer or ''} for p in lp.comports()]))";
      const { stdout } = await execFileAsync(this.getPythonExecutable(), ['-c', code], {
        windowsHide: true,
        encoding: 'utf8',
        timeout: 2500,
      });
      const parsed = JSON.parse((stdout || '').trim());
      if (Array.isArray(parsed) && parsed.length > 0) {
        const sorted = this._sortPortsPreferUsb(parsed);
        if (process.platform === 'win32') {
          this._portCache = {
            signature: sorted.map((p) => p.port).sort().join('|') || signature,
            ports: sorted,
            timestamp: Date.now(),
          };
        }
        return sorted;
      }
    } catch (e) {
      console.warn('[SerialService] Python list_ports failed, trying fast Windows registry query:', e.message);
    }

    // 3. Fast async Windows Registry fallback
    if (process.platform === 'win32') {
      const fallback = regPorts ?? (await this._scanRegistryPortsWin32());
      this._portCache = {
        signature: fallback.map((p) => p.port).sort().join('|'),
        ports: fallback,
        timestamp: Date.now(),
      };
      return fallback;
    }

    return [];
  }

  connect({ port, baudRate, onData, onError, onClose }) {
    if (this.activeProc) {
      this.disconnect();
    }

    this.activePort = port;
    this.activeBaud = baudRate;

    const proc = spawn(this.getPythonExecutable(), ['-u', this.workerScript, port, baudRate.toString()], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    this.activeProc = proc;

    proc.stdout.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      if (text.includes('__SERIAL_READY__')) {
        const clean = text.replace(/__SERIAL_READY__:[^\r\n]+\r?\n?/, '');
        if (clean && onData) onData(clean);
        return;
      }
      if (onData) onData(text);
    });

    proc.stderr.on('data', (chunk) => {
      const errText = chunk.toString('utf8');
      console.warn(`[SerialService stderr] ${errText}`);
      if (onError) onError(errText);
    });

    proc.on('close', (code) => {
      console.log(`[SerialService] Worker closed with code ${code}`);
      if (this.activeProc !== proc) return;
      this.activeProc = null;
      this.activePort = null;
      this.activeBaud = null;
      if (onClose) onClose({ code, port });
    });

    proc.on('error', (err) => {
      console.error('[SerialService] Process error:', err);
      if (onError) onError(err.message);
    });

    return { connected: true, port, baudRate };
  }

  write(data) {
    if (this.activeProc && this.activeProc.stdin && !this.activeProc.stdin.destroyed) {
      try {
        this.activeProc.stdin.write(data);
        return true;
      } catch (e) {
        console.error('[SerialService] Write error:', e);
      }
    }
    return false;
  }

  disconnect() {
    if (this.activeProc) {
      const wasPort = this.activePort;
      try {
        this.activeProc.kill();
      } catch (e) {}
      this.activeProc = null;
      this.activePort = null;
      this.activeBaud = null;
      return { disconnected: true, port: wasPort };
    }
    return { disconnected: true };
  }

  /**
   * Disconnects and waits for the serial worker process to close so Windows COM handles are released before flashing.
   */
  async disconnectAsync(timeoutMs = 1500) {
    const proc = this.activeProc;
    const wasPort = this.activePort;
    if (!proc) {
      return { disconnected: true, port: wasPort };
    }

    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      proc.once('close', () => {
        clearTimeout(timer);
        done();
      });
      this.disconnect();
    });

    await new Promise((resolve) => setTimeout(resolve, 150));
    return { disconnected: true, port: wasPort };
  }

  async resetBoard(port) {
    const targetPort = port || this.activePort;
    if (!targetPort) {
      return { success: false, error: 'No serial port selected' };
    }

    const code = [
      'import serial,time',
      `s=serial.Serial(${JSON.stringify(targetPort)},115200)`,
      's.setDTR(False); s.setRTS(True); time.sleep(0.12)',
      's.setRTS(False); s.setDTR(False); time.sleep(0.12)',
      's.close()',
    ].join('; ');

    try {
      await execFileAsync(this.getPythonExecutable(), ['-c', code], {
        windowsHide: true,
        timeout: 4000,
      });
      return { success: true, port: targetPort };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  isActive() {
    return this.activeProc !== null;
  }

  getActivePort() {
    return this.activePort;
  }
}

module.exports = new SerialService();
