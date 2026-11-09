#!/usr/bin/env python3
"""
IoT Box Studio - Fast PlatformIO Desktop IDE & Monitor Overlay
Provides a 1-click GUI to Edit, Verify (Compile), Upload (Flash), and Monitor ESP32.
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

PORT = 5080
PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
HTML_DIR = os.path.dirname(os.path.abspath(__file__))

class StudioHub:
    def __init__(self):
        self.ser = None
        self.serial_lock = threading.Lock()
        self.is_connected = False
        self.current_port = None
        self.current_baud = 115200
        self.stop_signal = threading.Event()
        self.read_thread = None
        self.subscribers = []
        self.is_building = False
        self.build_lock = threading.Lock()

    # -------------------------------------------------------------------------
    # SERIAL MANAGER
    # -------------------------------------------------------------------------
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

    def connect_serial(self, port_name, baud=115200):
        with self.serial_lock:
            if self.is_connected:
                self.disconnect_serial()

            try:
                self.ser = serial.Serial(port_name, baud, timeout=0.1)
                self.is_connected = True
                self.current_port = port_name
                self.current_baud = baud
                self.stop_signal.clear()
                self.read_thread = threading.Thread(target=self._serial_reader_loop, daemon=True)
                self.read_thread.start()
                return {"status": "ok", "port": port_name, "baud": baud}
            except serial.SerialException as e:
                err_str = str(e)
                if "PermissionError" in err_str or "Access is denied" in err_str:
                    return {
                        "status": "error",
                        "error": f"Port {port_name} is currently locked by another application (e.g. VS Code Serial Monitor or Arduino IDE). Close that monitor first or click 'Free Port'!"
                    }
                return {"status": "error", "error": f"Failed to open {port_name}: {err_str}"}

    def disconnect_serial(self):
        with self.serial_lock:
            self.stop_signal.set()
            if self.ser:
                try:
                    self.ser.close()
                except Exception:
                    pass
                self.ser = None
            self.is_connected = False
            port = self.current_port
            self.current_port = None
            return {"status": "ok", "closed_port": port}

    def send_serial(self, cmd_str, line_ending="\r\n"):
        with self.serial_lock:
            if not self.is_connected or not self.ser:
                return {"status": "error", "error": "Serial port not connected"}
            try:
                full_cmd = (cmd_str + line_ending).encode('utf-8', errors='ignore')
                self.ser.write(full_cmd)
                self.broadcast(f"➔ SENT: {cmd_str}\n", "sent", stream="serial")
                return {"status": "ok"}
            except Exception as e:
                return {"status": "error", "error": str(e)}

    def reset_esp32(self):
        with self.serial_lock:
            if not self.is_connected or not self.ser:
                return {"status": "error", "error": "Not connected to serial port"}
            try:
                self.broadcast("🔄 Pulsing DTR/RTS to restart ESP32...\n", "warn", stream="serial")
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

    def free_conflicting_ports(self):
        killed = []
        try:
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

    def _serial_reader_loop(self):
        while not self.stop_signal.is_set():
            if not self.ser or not self.is_connected:
                break
            try:
                data = self.ser.read(128)
                if data:
                    text = data.decode('utf-8', errors='replace')
                    self.broadcast(text, "raw", stream="serial")
            except Exception:
                break
            time.sleep(0.01)

    # -------------------------------------------------------------------------
    # BUILD & UPLOAD MANAGER (FAST PIO ENGINE)
    # -------------------------------------------------------------------------
    def trigger_build(self):
        if self.is_building:
            return {"status": "error", "error": "Build or upload is already running!"}
        
        threading.Thread(target=self._run_pio_task, args=(["pio", "run"], "build"), daemon=True).start()
        return {"status": "ok", "message": "Build started"}

    def trigger_upload(self, port_name=None):
        if self.is_building:
            return {"status": "error", "error": "Build or upload is already running!"}
        
        cmd = ["pio", "run", "--target", "upload"]
        if port_name:
            cmd.extend(["--upload-port", port_name])

        threading.Thread(target=self._run_pio_task, args=(cmd, "upload", port_name), daemon=True).start()
        return {"status": "ok", "message": "Upload started"}

    def _run_pio_task(self, cmd, task_type="build", port_name=None):
        with self.build_lock:
            self.is_building = True
            was_connected = self.is_connected
            reconnect_port = self.current_port or port_name
            reconnect_baud = self.current_baud

            # For upload: suspend serial port so COM3 is not locked by monitor
            if task_type == "upload" and was_connected:
                self.broadcast("🔌 Temporarily releasing COM port for flashing...\n", "info", stream="build")
                self.disconnect_serial()
                time.sleep(0.3)

            start_time = time.time()
            self.broadcast(f"\n=======================================================\n", "info", stream="build")
            self.broadcast(f"🚀 EXECUTING: {' '.join(cmd)}\n", "info", stream="build")
            self.broadcast(f"=======================================================\n", "info", stream="build")

            try:
                proc = subprocess.Popen(
                    cmd,
                    cwd=PROJECT_ROOT,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    shell=True,
                    bufsize=1
                )

                for line in proc.stdout:
                    self.broadcast(line, "raw", stream="build")

                proc.wait()
                duration = time.time() - start_time
                exit_code = proc.returncode

                if exit_code == 0:
                    self.broadcast(f"\n✨ {task_type.upper()} SUCCEEDED in {duration:.2f} seconds!\n", "ok", stream="build")
                else:
                    self.broadcast(f"\n❌ {task_type.upper()} FAILED with exit code {exit_code} ({duration:.2f}s)\n", "err", stream="build")

                # If upload succeeded and we were connected before, auto-reconnect!
                if task_type == "upload" and was_connected and reconnect_port and exit_code == 0:
                    self.broadcast(f"🔄 Flashing complete! Reconnecting to {reconnect_port} in 1s...\n", "info", stream="build")
                    time.sleep(1.0)
                    self.connect_serial(reconnect_port, reconnect_baud)

            except Exception as e:
                self.broadcast(f"\n❌ Execution error: {str(e)}\n", "err", stream="build")
            finally:
                self.is_building = False

    # -------------------------------------------------------------------------
    # FILE MANAGER (PROJECT EXPLORER & EDITOR)
    # -------------------------------------------------------------------------
    def get_file_tree(self):
        allowed_dirs = ["include", "src", "docs", "tools"]
        allowed_files = ["platformio.ini", "README.md", "IOT_BOX_FIRMWARE.ino", "monitor.cmd"]
        file_tree = []

        # Single top-level files
        for f in allowed_files:
            full_path = os.path.join(PROJECT_ROOT, f)
            if os.path.isfile(full_path):
                file_tree.append({
                    "name": f,
                    "path": f,
                    "type": "file"
                })

        # Folders
        for d in allowed_dirs:
            full_dir = os.path.join(PROJECT_ROOT, d)
            if os.path.isdir(full_dir):
                dir_obj = {"name": d, "path": d, "type": "directory", "children": []}
                for root, dirs, files in os.walk(full_dir):
                    dirs[:] = [sub for sub in dirs if sub not in [".pio", ".git", ".vscode", "__pycache__"]]
                    rel_root = os.path.relpath(root, PROJECT_ROOT).replace("\\", "/")
                    for file in files:
                        if file.endswith((".h", ".hpp", ".c", ".cpp", ".ino", ".md", ".ini", ".html", ".py", ".cmd")):
                            rel_file = os.path.join(rel_root, file).replace("\\", "/")
                            dir_obj["children"].append({
                                "name": file,
                                "path": rel_file,
                                "type": "file"
                            })
                file_tree.append(dir_obj)

        return file_tree

    def read_file(self, rel_path):
        clean_path = os.path.normpath(os.path.join(PROJECT_ROOT, rel_path))
        if not clean_path.startswith(PROJECT_ROOT) or not os.path.isfile(clean_path):
            return {"status": "error", "error": "Invalid or inaccessible file path"}
        try:
            with open(clean_path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()
            return {"status": "ok", "path": rel_path, "content": content}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    def save_file(self, rel_path, content):
        clean_path = os.path.normpath(os.path.join(PROJECT_ROOT, rel_path))
        if not clean_path.startswith(PROJECT_ROOT):
            return {"status": "error", "error": "Invalid file path"}
        try:
            with open(clean_path, "w", encoding="utf-8") as f:
                f.write(content)
            return {"status": "ok", "path": rel_path, "message": "File saved successfully"}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    # -------------------------------------------------------------------------
    # SSE BROADCAST
    # -------------------------------------------------------------------------
    def subscribe(self):
        q = queue.Queue(maxsize=1500)
        self.subscribers.append(q)
        return q

    def unsubscribe(self, q):
        if q in self.subscribers:
            self.subscribers.remove(q)

    def broadcast(self, text, kind="raw", stream="serial"):
        dead = []
        payload = {"text": text, "type": kind, "stream": stream}
        for q in self.subscribers:
            try:
                q.put_nowait(payload)
            except queue.Full:
                dead.append(q)
        for q in dead:
            self.unsubscribe(q)

hub = StudioHub()

class StudioHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=HTML_DIR, **kwargs)

    def log_message(self, format, *args):
        pass # Quiet server

    def do_GET(self):
        if self.path == '/api/ports':
            self.send_json(hub.get_ports())
        elif self.path == '/api/status':
            self.send_json({
                "connected": hub.is_connected,
                "port": hub.current_port,
                "baud": hub.current_baud,
                "building": hub.is_building
            })
        elif self.path == '/api/files':
            self.send_json(hub.get_file_tree())
        elif self.path.startswith('/api/file/read'):
            from urllib.parse import parse_qs, urlparse
            query = parse_qs(urlparse(self.path).query)
            rel_path = query.get("path", [""])[0]
            self.send_json(hub.read_file(rel_path))
        elif self.path == '/api/stream':
            self.handle_sse_stream()
        elif self.path == '/' or self.path == '/index.html':
            # Serve studio.html as the primary application
            studio_html_path = os.path.join(HTML_DIR, "studio.html")
            if os.path.exists(studio_html_path):
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.end_headers()
                with open(studio_html_path, 'rb') as f:
                    self.wfile.write(f.read())
            else:
                super().do_GET()
        else:
            super().do_GET()

    def do_POST(self):
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length) if content_length > 0 else b'{}'
        try:
            data = json.loads(body.decode('utf-8'))
        except Exception:
            data = {}

        if self.path == '/api/file/save':
            self.send_json(hub.save_file(data.get("path", ""), data.get("content", "")))
        elif self.path == '/api/build':
            self.send_json(hub.trigger_build())
        elif self.path == '/api/upload':
            self.send_json(hub.trigger_upload(data.get("port", None)))
        elif self.path == '/api/connect':
            self.send_json(hub.connect_serial(data.get("port", ""), int(data.get("baud", 115200))))
        elif self.path == '/api/disconnect':
            self.send_json(hub.disconnect_serial())
        elif self.path == '/api/send':
            self.send_json(hub.send_serial(data.get("command", ""), data.get("line_ending", "\r\n")))
        elif self.path == '/api/reset':
            self.send_json(hub.reset_esp32())
        elif self.path == '/api/free_port':
            self.send_json(hub.free_conflicting_ports())
        else:
            self.send_error(404, "Endpoint not found")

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

        q = hub.subscribe()
        try:
            self.wfile.write(b": connected\n\n")
            self.wfile.flush()

            while True:
                try:
                    item = q.get(timeout=1.0)
                    msg = f"data: {json.dumps(item)}\n\n".encode('utf-8')
                    self.wfile.write(msg)
                    self.wfile.flush()
                except queue.Empty:
                    self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            hub.unsubscribe(q)

def find_free_port(start_port):
    port = start_port
    while port < start_port + 50:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(('127.0.0.1', port)) != 0:
                return port
            port += 1
    return start_port

class DesktopNotchBridge:
    def __init__(self, window=None):
        self.window = window
        self.is_expanded = False

    def set_window(self, window):
        self.window = window

    def expand_notch(self):
        if not self.window:
            return {"status": "error", "message": "No window"}
        try:
            import webview
            screen = self.window.screen or webview.screens[0]
            sw = screen.width
            sh = screen.height
            w = min(1360, sw - 40)
            h = min(840, sh - 60)
            x = (sw - w) // 2
            y = 0
            self.window.resize(w, h)
            self.window.move(x, y)
            self.is_expanded = True
            return {"status": "ok", "expanded": True, "w": w, "h": h}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    def collapse_notch(self):
        if not self.window:
            return {"status": "error", "message": "No window"}
        try:
            import webview
            screen = self.window.screen or webview.screens[0]
            sw = screen.width
            w = 580
            h = 46
            x = (sw - w) // 2
            y = 0
            self.window.resize(w, h)
            self.window.move(x, y)
            self.is_expanded = False
            return {"status": "ok", "expanded": False, "w": w, "h": h}
        except Exception as e:
            return {"status": "error", "error": str(e)}

    def close_app(self):
        if self.window:
            self.window.destroy()
        return {"status": "ok"}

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
            cmd = [p, f"--app={url}", "--window-size=1360,860"]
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

    print("=" * 72)
    print("      ⚡ IOT BOX NATIVE CAMERA NOTCH & ENGINEERING COCKPIT      ")
    print("=" * 72)
    print(f" [OK] Local Server running on: {url}")
    print(f" [OK] Project Directory: {PROJECT_ROOT}")
    print(" [OK] Fast PlatformIO Incremental Build Engine Connected.")
    print(" [OK] Plugging Native Transparent Notch directly under camera...")
    print(" [TIP] Press Ctrl+C in this terminal or click ✕ on the notch to close.")
    print("=" * 72)

    ThreadingHTTPServer.allow_reuse_address = True
    httpd = ThreadingHTTPServer(("127.0.0.1", actual_port), StudioHandler)

    # Start background HTTP/SSE server thread
    server_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    server_thread.start()

    # Launch Native Always-On-Top Frameless Transparent Camera Notch
    bridge = DesktopNotchBridge()
    try:
        import webview
        screen = webview.screens[0]
        sw = screen.width
        w = 580
        h = 46
        x = (sw - w) // 2
        y = 0

        win = webview.create_window(
            title='IoT Box Notch',
            url=url,
            width=w,
            height=h,
            x=x,
            y=0,
            frameless=True,
            on_top=True,
            transparent=True,
            easy_drag=False,
            js_api=bridge
        )
        bridge.set_window(win)
        webview.start(debug=False)
    except Exception as e:
        print(f" [WARN] Native pywebview notch notice: {e}")
        print(" [INFO] Falling back to desktop window overlay...")
        launch_desktop_window(url)
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            pass
    finally:
        hub.disconnect_serial()
        print("\n[OK] IoT Box Native Notch shut down cleanly.")
        sys.exit(0)

if __name__ == '__main__':
    main()
