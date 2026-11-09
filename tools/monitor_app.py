#!/usr/bin/env python3
"""
IoT Box Desktop Serial Monitor & Diagnostic Cockpit
Light Theme - Professional Desktop UI
"""

import os
import sys
import time
import json
import socket
import threading
import queue
import subprocess
import webbrowser
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import serial
import serial.tools.list_ports as list_ports

PORT = 5055
HTML_DIR = os.path.dirname(os.path.abspath(__file__))

class SerialManager:
    def __init__(self):
        self.ser = None
        self.lock = threading.Lock()
        self.is_connected = False
        self.current_port = None
        self.current_baud = 115200
        self.subscribers = []
        self.read_thread = None
        self.stop_signal = threading.Event()

    def get_ports(self):
        ports = []
        for p in list_ports.comports():
            desc = p.description or ""
            hwid = p.hwid or ""
            is_esp = bool("1A86" in hwid or "303A" in hwid or "10C4" in hwid or "CP210" in desc or "CH340" in desc or "CH341" in desc or "ESP" in desc or "FTDI" in desc)
            ports.append({
                "port": p.device,
                "device": p.device,
                "desc": desc,
                "description": desc,
                "hwid": hwid,
                "is_esp": is_esp
            })
        return ports

    def connect(self, port_name, baud=115200):
        with self.lock:
            if self.is_connected:
                self.disconnect()

            try:
                self.ser = serial.Serial(port_name, baud, timeout=0.1)
                self.is_connected = True
                self.current_port = port_name
                self.current_baud = baud
                self.stop_signal.clear()
                self.read_thread = threading.Thread(target=self._reader_loop, daemon=True)
                self.read_thread.start()
                return {"status": "ok", "port": port_name, "baud": baud}
            except serial.SerialException as e:
                err_str = str(e)
                if "PermissionError" in err_str or "Access is denied" in err_str:
                    return {
                        "status": "error",
                        "error": f"Port {port_name} is currently in use by another application (e.g. VS Code Serial Monitor or Arduino IDE). Close that monitor first or click 'Free Port'!"
                    }
                return {"status": "error", "error": f"Failed to open {port_name}: {err_str}"}

    def disconnect(self):
        with self.lock:
            self.stop_signal.set()
            if self.ser:
                try:
                    self.ser.close()
                except Exception:
                    pass
                self.ser = None
            self.is_connected = False
            self.current_port = None
            return {"status": "ok"}

    def send(self, command_str, line_ending="\r\n"):
        with self.lock:
            if not self.is_connected or not self.ser:
                return {"status": "error", "error": "Not connected to any serial port"}
            try:
                full_cmd = (command_str + line_ending).encode('utf-8', errors='ignore')
                self.ser.write(full_cmd)
                self.broadcast(f"➔ SENT: {command_str}\n", "sent")
                return {"status": "ok"}
            except Exception as e:
                return {"status": "error", "error": str(e)}

    def reset_board(self):
        with self.lock:
            if not self.is_connected or not self.ser:
                return {"status": "error", "error": "Not connected"}
            try:
                self.broadcast("🔄 Triggering ESP32 Hardware Reset (DTR/RTS pulse)...\n", "warn")
                self.ser.dtr = False
                self.ser.rts = True
                time.sleep(0.12)
                self.ser.dtr = True
                self.ser.rts = False
                time.sleep(0.12)
                self.ser.dtr = False
                self.ser.rts = False
                return {"status": "ok"}
            except Exception as e:
                return {"status": "error", "error": str(e)}

    def kill_conflicting_monitors(self):
        killed = []
        try:
            # Look for rogue pio device monitor or python monitor processes
            res = subprocess.run(
                ["powershell", "-NoProfile", "-Command", 
                 "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'device monitor|monitor_app' -and $_.ProcessId -ne $PID } | Select-Object -ExpandProperty ProcessId"],
                capture_output=True, text=True
            )
            pids = res.stdout.strip().split()
            for pid in pids:
                if pid and pid.isdigit():
                    subprocess.run(["powershell", "-NoProfile", "-Command", f"Stop-Process -Id {pid} -Force -ErrorAction SilentlyContinue"])
                    killed.append(pid)
        except Exception:
            pass
        return {"status": "ok", "killed_pids": killed}

    def _reader_loop(self):
        while not self.stop_signal.is_set():
            if not self.ser or not self.is_connected:
                break
            try:
                data = self.ser.read(128)
                if data:
                    text = data.decode('utf-8', errors='replace')
                    self.broadcast(text, "raw")
            except Exception:
                break
            time.sleep(0.01)

    def subscribe(self):
        q = queue.Queue(maxsize=1000)
        self.subscribers.append(q)
        return q

    def unsubscribe(self, q):
        if q in self.subscribers:
            self.subscribers.remove(q)

    def broadcast(self, text, kind="raw"):
        dead = []
        for q in self.subscribers:
            try:
                q.put_nowait({"text": text, "type": kind})
            except queue.Full:
                dead.append(q)
        for q in dead:
            self.unsubscribe(q)

sm = SerialManager()

class ApiHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=HTML_DIR, **kwargs)

    def log_message(self, format, *args):
        # Quiet logger
        pass

    def do_GET(self):
        if self.path == '/api/ports':
            self.send_json(sm.get_ports())
        elif self.path == '/api/status':
            self.send_json({
                "connected": sm.is_connected,
                "port": sm.current_port,
                "baud": sm.current_baud
            })
        elif self.path == '/api/stream':
            self.handle_sse_stream()
        else:
            # Serve index.html and static files
            super().do_GET()

    def do_POST(self):
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length) if content_length > 0 else b'{}'
        try:
            data = json.loads(body.decode('utf-8'))
        except Exception:
            data = {}

        if self.path == '/api/connect':
            port_name = data.get('port', '')
            baud = int(data.get('baud', 115200))
            res = sm.connect(port_name, baud)
            self.send_json(res)
        elif self.path == '/api/disconnect':
            self.send_json(sm.disconnect())
        elif self.path == '/api/send':
            cmd = data.get('command', '')
            le = data.get('line_ending', '\r\n')
            self.send_json(sm.send(cmd, le))
        elif self.path == '/api/reset':
            self.send_json(sm.reset_board())
        elif self.path == '/api/free_port':
            self.send_json(sm.kill_conflicting_monitors())
        else:
            self.send_error(404, "Unknown API endpoint")

    def send_json(self, obj):
        payload = json.dumps(obj).encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', len(payload))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(payload)

    def handle_sse_stream(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('Connection', 'keep-alive')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()

        q = sm.subscribe()
        try:
            # Send initial keepalive
            self.wfile.write(b": keepalive\n\n")
            self.wfile.flush()

            while True:
                try:
                    item = q.get(timeout=1.0)
                    line_data = json.dumps(item)
                    msg = f"data: {line_data}\n\n".encode('utf-8')
                    self.wfile.write(msg)
                    self.wfile.flush()
                except queue.Empty:
                    # Keepalive ping
                    self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            sm.unsubscribe(q)

def find_free_port(start_port):
    port = start_port
    while port < start_port + 50:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(('127.0.0.1', port)) != 0:
                return port
            port += 1
    return start_port

def launch_desktop_window(url):
    edge_paths = [
        os.path.expandvars(r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%LocalAppData%\Microsoft\Edge\Application\msedge.exe"),
    ]
    chrome_paths = [
        os.path.expandvars(r"%ProgramFiles%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LocalAppData%\Google\Chrome\Application\chrome.exe"),
    ]

    for p in edge_paths + chrome_paths:
        if os.path.exists(p):
            cmd = [p, f"--app={url}", "--window-size=1080,750"]
            try:
                subprocess.Popen(cmd)
                return True
            except Exception:
                pass

    webbrowser.open(url)
    return False

def main():
    actual_port = find_free_port(PORT)
    url = f"http://127.0.0.1:{actual_port}/"

    print("=" * 68)
    print("      IOT BOX PRO SERIAL MONITOR & DIAGNOSTIC COCKPIT (LIGHT)      ")
    print("=" * 68)
    print(f" [OK] Local Server running on: {url}")
    print(" [OK] Scanning available COM ports via PySerial...")
    print(" [OK] Launching standalone desktop light-theme window...")
    print(" [TIP] Press Ctrl+C in this terminal when finished.")
    print("=" * 68)

    ThreadingHTTPServer.allow_reuse_address = True
    httpd = ThreadingHTTPServer(("127.0.0.1", actual_port), ApiHandler)

    threading.Thread(target=lambda: (time.sleep(0.4), launch_desktop_window(url)), daemon=True).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        sm.disconnect()
        print("\n[OK] Monitor shut down cleanly.")
        sys.exit(0)

if __name__ == '__main__':
    main()
