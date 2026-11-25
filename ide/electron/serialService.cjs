const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

class SerialService {
  constructor() {
    this.activeProc = null;
    this.activePort = null;
    this.activeBaud = null;
    this.pythonExe = this._resolvePython();
    this.workerScript = path.join(__dirname, 'serialWorker.py');
  }

  _resolvePython() {
    const userProfile = process.env.USERPROFILE || os.homedir();
    const pioPyWin = path.join(userProfile, '.platformio', 'penv', 'Scripts', 'python.exe');
    const pioPyUnix = path.join(userProfile, '.platformio', 'penv', 'bin', 'python');
    
    if (fs.existsSync(pioPyWin)) return pioPyWin;
    if (fs.existsSync(pioPyUnix)) return pioPyUnix;
    return 'python';
  }

  listPorts() {
    // 1. Try python pyserial list_ports
    try {
      const code = "import serial.tools.list_ports as lp, json; print(json.dumps([{'port': p.device, 'description': p.description, 'manufacturer': p.manufacturer or ''} for p in lp.comports()]))";
      const out = execSync(`"${this.pythonExe}" -c "${code}"`, {
        windowsHide: true,
        encoding: 'utf8',
        timeout: 4000,
      });
      const parsed = JSON.parse(out.trim());
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch (e) {
      console.warn('[SerialService] Python list_ports failed, trying PowerShell:', e.message);
    }

    // 2. Windows PowerShell fallback via Registry
    if (process.platform === 'win32') {
      try {
        const psCmd = 'Get-ItemProperty -Path "HKLM:\\HARDWARE\\DEVICEMAP\\SERIALCOMM" -ErrorAction SilentlyContinue | ForEach-Object { $_.PSObject.Properties } | Where-Object { $_.Name -notmatch "^(PS|PSPath|PSParentPath|PSChildName|PSDrive|PSProvider)$" } | ForEach-Object { $_.Value }';
        const out = execSync(`powershell -NoProfile -Command "${psCmd}"`, {
          windowsHide: true,
          encoding: 'utf8',
          timeout: 4000,
        });
        const ports = out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        if (ports.length > 0) {
          return ports.map((p) => ({
            port: p,
            description: `Serial Device (${p})`,
            manufacturer: 'Generic',
          }));
        }
      } catch (e) {
        console.warn('[SerialService] PowerShell list_ports failed:', e.message);
      }
    }

    return [];
  }

  connect({ port, baudRate, onData, onError, onClose }) {
    if (this.activeProc) {
      this.disconnect();
    }

    this.activePort = port;
    this.activeBaud = baudRate;

    const proc = spawn(this.pythonExe, ['-u', this.workerScript, port, baudRate.toString()], {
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
      const wasPort = this.activePort;
      this.activeProc = null;
      this.activePort = null;
      this.activeBaud = null;
      if (onClose) onClose({ code, port: wasPort });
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

  resetBoard(port) {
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
      execSync(`"${this.pythonExe}" -c "${code}"`, {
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
