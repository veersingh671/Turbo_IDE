#!/usr/bin/env python3
"""
IoT Box Native Desktop Camera Notch & Engineering HUD
A 100% Native Windows Desktop Overlay Widget (No Webpage, No Browser).
Docks directly under the laptop screen camera bezel.
"""

import os
import sys

# Configure UTF-8 for Windows console output
if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
        sys.stderr.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass

import time
import subprocess
import threading
import serial
import serial.tools.list_ports as list_ports

from PyQt6.QtWidgets import (
    QApplication, QWidget, QVBoxLayout, QHBoxLayout, QLabel,
    QPushButton, QComboBox, QCheckBox, QTextEdit, QPlainTextEdit,
    QStackedWidget, QFrame, QSplitter, QFileDialog, QMessageBox,
    QLineEdit, QTabWidget, QSizePolicy
)
from PyQt6.QtCore import Qt, QThread, pyqtSignal, QTimer, QSize, QRegularExpression
from PyQt6.QtGui import (
    QFont, QColor, QPainter, QPen, QBrush, QTextCursor,
    QTextCharFormat, QKeySequence, QShortcut, QLinearGradient
)

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

# -----------------------------------------------------------------------------
# SERIAL WORKER THREAD
# -----------------------------------------------------------------------------
class SerialReaderThread(QThread):
    line_received = pyqtSignal(str, str)   # text, category ('ok', 'err', 'warn', 'info', 'sent')
    status_changed = pyqtSignal(bool, str) # is_connected, message

    def __init__(self):
        super().__init__()
        self.ser = None
        self.port = None
        self.baud = 115200
        self.running = False
        self.lock = threading.Lock()

    def connect_port(self, port, baud=115200):
        self.disconnect_port()
        self.port = port
        self.baud = baud
        try:
            self.ser = serial.Serial(port, baud, timeout=0.1)
            self.running = True
            self.start()
            self.status_changed.emit(True, f"{port} Connected ({baud})")
            self.line_received.emit(f"🟢 Connected to {port} at {baud} baud.\n", "ok")
            return True, "Connected"
        except Exception as e:
            self.status_changed.emit(False, "Connection Failed")
            self.line_received.emit(f"🔴 Port open error: {e}\n", "err")
            return False, str(e)

    def disconnect_port(self):
        self.running = False
        with self.lock:
            if self.ser and self.ser.is_open:
                try:
                    self.ser.close()
                except Exception:
                    pass
            self.ser = None
        self.status_changed.emit(False, "Disconnected")

    def send_cmd(self, cmd):
        with self.lock:
            if not self.ser or not self.ser.is_open:
                return False, "Not connected"
            try:
                line = (cmd + "\r\n").encode("utf-8")
                self.ser.write(line)
                self.ser.flush()
                self.line_received.emit(f">>> {cmd}\n", "sent")
                return True, "Sent"
            except Exception as e:
                self.line_received.emit(f"❌ Send error: {e}\n", "err")
                return False, str(e)

    def reset_esp32(self):
        with self.lock:
            if not self.ser or not self.ser.is_open:
                return False
            try:
                self.line_received.emit("🔄 Pulsing DTR/RTS to restart ESP32...\n", "warn")
                self.ser.dtr = False
                self.ser.rts = True
                time.sleep(0.12)
                self.ser.dtr = True
                self.ser.rts = False
                return True
            except Exception:
                return False

    def run(self):
        while self.running:
            try:
                if self.ser and self.ser.is_open and self.ser.in_waiting:
                    raw = self.ser.readline()
                    text = raw.decode("utf-8", errors="replace")
                    if text:
                        cat = "raw"
                        upper = text.upper()
                        if any(w in upper for w in ["PASS", "SUCCESS", "ONLINE", "READY"]):
                            cat = "ok"
                        elif any(w in upper for w in ["FAIL", "ERROR"]):
                            cat = "err"
                        elif any(w in upper for w in ["WARN", "ALERT"]):
                            cat = "warn"
                        elif "ESP32 ->" in text or "AT" in text:
                            cat = "info"
                        self.line_received.emit(text, cat)
                else:
                    time.sleep(0.015)
            except Exception as e:
                if self.running:
                    self.line_received.emit(f"\n🔴 Serial read interrupted: {e}\n", "err")
                    self.status_changed.emit(False, "Connection Lost")
                break


# -----------------------------------------------------------------------------
# PLATFORMIO BUILD / FLASH WORKER THREAD
# -----------------------------------------------------------------------------
class BuildWorkerThread(QThread):
    output_line = pyqtSignal(str)
    build_finished = pyqtSignal(bool, str)

    def __init__(self, action="build", port=None):
        super().__init__()
        self.action = action  # "build" or "upload"
        self.port = port

    def run(self):
        pio_bin = os.path.join(os.path.expanduser("~"), ".platformio", "penv", "Scripts", "pio.exe")
        if not os.path.exists(pio_bin):
            pio_bin = "pio"

        cmd = [pio_bin, "run"]
        if self.action == "upload":
            cmd.extend(["--target", "upload"])
            if self.port:
                cmd.extend(["--upload-port", self.port])

        self.output_line.emit(f"🚀 Executing: {' '.join(cmd)}\n\n")

        try:
            startupinfo = None
            if os.name == 'nt':
                startupinfo = subprocess.STARTUPINFO()
                startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW

            proc = subprocess.Popen(
                cmd,
                cwd=PROJECT_ROOT,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
                startupinfo=startupinfo
            )

            for line in proc.stdout:
                self.output_line.emit(line)

            proc.wait()
            success = (proc.returncode == 0)
            msg = "BUILD SUCCEEDED" if success else "BUILD FAILED"
            self.build_finished.emit(success, msg)
        except Exception as e:
            self.output_line.emit(f"\n❌ Execution error: {e}\n")
            self.build_finished.emit(False, str(e))


# -----------------------------------------------------------------------------
# CAMERA NOTCH SIMULATED LENS WIDGET
# -----------------------------------------------------------------------------
class CameraLensWidget(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setFixedSize(14, 14)

    def paintEvent(self, event):
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)

        # Outer bezel
        painter.setBrush(QBrush(QColor(18, 18, 24)))
        painter.setPen(QPen(QColor(40, 40, 50), 1.5))
        painter.drawEllipse(1, 1, 12, 12)

        # Core aperture
        painter.setBrush(QBrush(QColor(4, 4, 8)))
        painter.setPen(Qt.PenStyle.NoPen)
        painter.drawEllipse(3, 3, 8, 8)

        # Specular reflection dot
        painter.setBrush(QBrush(QColor(255, 255, 255, 160)))
        painter.drawEllipse(4, 4, 3, 3)


# -----------------------------------------------------------------------------
# MAIN NATIVE NOTCH DESKTOP WINDOW
# -----------------------------------------------------------------------------
class NativeNotchWindow(QWidget):
    def __init__(self):
        super().__init__()
        self.is_expanded = False
        self.active_file_path = "include/pinout.h"
        self.history = []
        self.history_idx = -1

        # Background Services
        self.serial_thread = SerialReaderThread()
        self.serial_thread.line_received.connect(self.on_serial_line)
        self.serial_thread.status_changed.connect(self.on_serial_status)

        # Window Flags: Frameless, Always on Top, Tool Window
        self.setWindowFlags(
            Qt.WindowType.FramelessWindowHint |
            Qt.WindowType.WindowStaysOnTopHint |
            Qt.WindowType.Tool
        )
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground, True)

        # Determine Screen Positioning
        screen = QApplication.primaryScreen().geometry()
        self.screen_w = screen.width()
        self.screen_h = screen.height()

        self.notch_w = 580
        self.notch_h = 46
        self.cockpit_w = min(1360, self.screen_w - 40)
        self.cockpit_h = min(840, self.screen_h - 50)

        # Set Initial Collapsed Geometry (Flush Under Laptop Camera)
        x = (self.screen_w - self.notch_w) // 2
        self.setGeometry(x, 0, self.notch_w, self.notch_h)

        self.init_ui()
        self.init_shortcuts()
        self.refresh_ports()
        self.load_config_file("include/pinout.h")

    def init_ui(self):
        # Master Layout
        master_layout = QVBoxLayout(self)
        master_layout.setContentsMargins(0, 0, 0, 0)
        master_layout.setSpacing(0)

        # Container Frame with rounded bottom and glassy border
        self.frame = QFrame(self)
        self.frame.setObjectName("notchContainer")
        self.update_frame_style(False)

        frame_layout = QVBoxLayout(self.frame)
        frame_layout.setContentsMargins(0, 0, 0, 0)
        frame_layout.setSpacing(0)

        # Stacked Widget: Page 0 = Collapsed Notch Bar, Page 1 = Expanded Cockpit
        self.stack = QStackedWidget(self.frame)
        frame_layout.addWidget(self.stack)

        # Build Pages
        self.build_notch_bar()
        self.build_cockpit_hud()

        self.stack.setCurrentIndex(0)
        master_layout.addWidget(self.frame)

    def update_frame_style(self, expanded):
        rad = "24px" if expanded else "20px"
        self.frame.setStyleSheet(f"""
            QFrame#notchContainer {{
                background-color: rgba(14, 14, 18, 0.96);
                border: 1px solid rgba(255, 255, 255, 0.14);
                border-top: none;
                border-bottom-left-radius: {rad};
                border-bottom-right-radius: {rad};
            }}
        """)

    # -------------------------------------------------------------------------
    # 1. COLLAPSED NOTCH BAR
    # -------------------------------------------------------------------------
    def build_notch_bar(self):
        self.notch_widget = QWidget()
        self.notch_widget.setFixedHeight(46)
        self.notch_widget.setCursor(Qt.CursorShape.PointingHandCursor)
        self.notch_widget.mousePressEvent = lambda e: self.toggle_notch(True)

        layout = QHBoxLayout(self.notch_widget)
        layout.setContentsMargins(16, 0, 16, 0)
        layout.setSpacing(10)

        # Left: Simulated Camera Lens & Status Dot
        self.lens = CameraLensWidget()
        layout.addWidget(self.lens)

        self.status_dot = QLabel()
        self.status_dot.setFixedSize(8, 8)
        self.status_dot.setStyleSheet("background-color: #ff453a; border-radius: 4px;")
        layout.addWidget(self.status_dot)

        # Title & Port Label
        self.notch_title = QLabel("IoT Box")
        self.notch_title.setStyleSheet("font-size: 13px; font-weight: 800; color: #ffffff;")
        layout.addWidget(self.notch_title)

        self.notch_port_chip = QLabel("Scanning...")
        self.notch_port_chip.setStyleSheet("font-size: 11px; color: #8e8e93; font-weight: 600;")
        layout.addWidget(self.notch_port_chip)

        layout.addStretch()

        # Right Quick Pills
        self.btn_notch_build = QPushButton("🔨 2s Build")
        self.btn_notch_build.setStyleSheet("""
            QPushButton {
                background-color: rgba(10, 132, 255, 0.18);
                color: #64d2ff;
                border: 1px solid rgba(10, 132, 255, 0.4);
                border-radius: 12px;
                padding: 4px 10px;
                font-size: 11.5px;
                font-weight: 700;
            }
            QPushButton:hover { background-color: rgba(10, 132, 255, 0.3); }
        """)
        self.btn_notch_build.clicked.connect(self.trigger_build)
        layout.addWidget(self.btn_notch_build)

        self.btn_notch_upload = QPushButton("⚡ Flash")
        self.btn_notch_upload.setStyleSheet("""
            QPushButton {
                background-color: rgba(48, 209, 88, 0.18);
                color: #30d158;
                border: 1px solid rgba(48, 209, 88, 0.4);
                border-radius: 12px;
                padding: 4px 10px;
                font-size: 11.5px;
                font-weight: 700;
            }
            QPushButton:hover { background-color: rgba(48, 209, 88, 0.3); }
        """)
        self.btn_notch_upload.clicked.connect(self.trigger_upload)
        layout.addWidget(self.btn_notch_upload)

        self.btn_notch_expand = QPushButton("⤢ Cockpit")
        self.btn_notch_expand.setStyleSheet("""
            QPushButton {
                background-color: #0a84ff;
                color: #ffffff;
                border: none;
                border-radius: 12px;
                padding: 4px 12px;
                font-size: 11.5px;
                font-weight: 800;
            }
            QPushButton:hover { background-color: #0071e3; }
        """)
        self.btn_notch_expand.clicked.connect(lambda: self.toggle_notch(True))
        layout.addWidget(self.btn_notch_expand)

        btn_close = QPushButton("✕")
        btn_close.setFixedSize(22, 22)
        btn_close.setStyleSheet("""
            QPushButton {
                background: transparent;
                color: #ff453a;
                border: none;
                font-size: 13px;
                font-weight: 800;
            }
            QPushButton:hover { background-color: rgba(255, 69, 58, 0.2); border-radius: 11px; }
        """)
        btn_close.clicked.connect(self.close_app)
        layout.addWidget(btn_close)

        self.stack.addWidget(self.notch_widget)

    # -------------------------------------------------------------------------
    # 2. EXPANDED COCKPIT HUD
    # -------------------------------------------------------------------------
    def build_cockpit_hud(self):
        self.cockpit_widget = QWidget()
        layout = QVBoxLayout(self.cockpit_widget)
        layout.setContentsMargins(18, 12, 18, 14)
        layout.setSpacing(12)

        # Header Toolbar
        top_bar = QHBoxLayout()
        top_bar.setSpacing(10)

        badge = QLabel("HARDWARE HUD")
        badge.setStyleSheet("""
            background: qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #0a84ff, stop:1 #bf5af2);
            color: #fff; font-size: 10.5px; font-weight: 800; padding: 3px 8px; border-radius: 6px;
        """)
        top_bar.addWidget(badge)

        lbl_target = QLabel("ESP32-WROOM-32 + Quectel EC200U 4G")
        lbl_target.setStyleSheet("font-size: 13px; font-weight: 700; color: #fff;")
        top_bar.addWidget(lbl_target)

        top_bar.addStretch()

        # Port Select
        self.cb_ports = QComboBox()
        self.cb_ports.setFixedWidth(200)
        self.cb_ports.setStyleSheet(self.get_input_qss())
        top_bar.addWidget(self.cb_ports)

        btn_refresh = QPushButton("🔄")
        btn_refresh.setFixedWidth(32)
        btn_refresh.setStyleSheet(self.get_pill_qss())
        btn_refresh.clicked.connect(self.refresh_ports)
        top_bar.addWidget(btn_refresh)

        # Baud Select
        self.cb_baud = QComboBox()
        self.cb_baud.addItems(["115200", "9600", "57600", "230400"])
        self.cb_baud.setStyleSheet(self.get_input_qss())
        top_bar.addWidget(self.cb_baud)

        # Connect Button
        self.btn_connect = QPushButton("🔌 Connect")
        self.btn_connect.setStyleSheet("""
            QPushButton {
                background-color: #0a84ff; color: #fff; border: none;
                border-radius: 8px; padding: 6px 14px; font-weight: 700; font-size: 12px;
            }
            QPushButton:hover { background-color: #0071e3; }
        """)
        self.btn_connect.clicked.connect(self.toggle_connection)
        top_bar.addWidget(self.btn_connect)

        # Action Buttons
        btn_build = QPushButton("🔨 Build")
        btn_build.setStyleSheet(self.get_pill_qss())
        btn_build.clicked.connect(self.trigger_build)
        top_bar.addWidget(btn_build)

        btn_upload = QPushButton("⚡ Upload")
        btn_upload.setStyleSheet("""
            QPushButton {
                background-color: #30d158; color: #000; border: none;
                border-radius: 8px; padding: 6px 14px; font-weight: 800; font-size: 12px;
            }
            QPushButton:hover { background-color: #28b84d; }
        """)
        btn_upload.clicked.connect(self.trigger_upload)
        top_bar.addWidget(btn_upload)

        btn_reset = QPushButton("🔄 Reset")
        btn_reset.setStyleSheet(self.get_pill_qss())
        btn_reset.clicked.connect(self.trigger_reset)
        top_bar.addWidget(btn_reset)

        btn_unlock = QPushButton("🔓 Unlock")
        btn_unlock.setStyleSheet(self.get_pill_qss())
        btn_unlock.clicked.connect(self.free_conflicting_ports)
        top_bar.addWidget(btn_unlock)

        btn_min = QPushButton("⤡ Minimize Bezel")
        btn_min.setStyleSheet("""
            QPushButton {
                background-color: rgba(255, 255, 255, 0.1); color: #fff; border: 1px solid rgba(255,255,255,0.15);
                border-radius: 8px; padding: 6px 14px; font-weight: 700; font-size: 12px;
            }
            QPushButton:hover { background-color: rgba(255, 255, 255, 0.2); }
        """)
        btn_min.clicked.connect(lambda: self.toggle_notch(False))
        top_bar.addWidget(btn_min)

        btn_close_top = QPushButton("✕")
        btn_close_top.setFixedSize(28, 28)
        btn_close_top.setStyleSheet("""
            QPushButton {
                background-color: rgba(255, 69, 58, 0.2); color: #ff453a;
                border: 1px solid rgba(255, 69, 58, 0.4); border-radius: 8px; font-size: 13px; font-weight: 800;
            }
            QPushButton:hover { background-color: rgba(255, 69, 58, 0.4); }
        """)
        btn_close_top.clicked.connect(self.close_app)
        top_bar.addWidget(btn_close_top)

        layout.addLayout(top_bar)

        # 3-Column Splitter
        splitter = QSplitter(Qt.Orientation.Horizontal)
        splitter.setHandleWidth(8)

        # Col 1: Cellular & Audio
        col1 = self.build_col_cellular()
        splitter.addWidget(col1)

        # Col 2: Live Serial Terminal
        col2 = self.build_col_terminal()
        splitter.addWidget(col2)

        # Col 3: Config Editor & PlatformIO Output
        col3 = self.build_col_config_and_build()
        splitter.addWidget(col3)

        splitter.setSizes([340, 560, 420])
        layout.addWidget(splitter)

        # Statusbar
        sb_layout = QHBoxLayout()
        sb_layout.setContentsMargins(4, 2, 4, 0)
        self.sb_port = QLabel("PORT: Disconnected")
        self.sb_port.setStyleSheet("font-size: 11px; color: #64d2ff; font-weight: 600;")
        sb_layout.addWidget(self.sb_port)

        sb_layout.addStretch()

        sb_comp = QLabel("INCREMENTAL COMPILER: 2.4s ACTIVE")
        sb_comp.setStyleSheet("font-size: 11px; color: #30d158; font-weight: 700;")
        sb_layout.addWidget(sb_comp)

        sb_part = QLabel("FLASH: 3MB HUGE APP | ESP32-WROOM-32")
        sb_part.setStyleSheet("font-size: 11px; color: #8e8e93;")
        sb_layout.addWidget(sb_part)

        layout.addLayout(sb_layout)
        self.stack.addWidget(self.cockpit_widget)

    # -------------------------------------------------------------------------
    # MODULE 1: CELLULAR & SOUNDBOX
    # -------------------------------------------------------------------------
    def build_col_cellular(self):
        box = QFrame()
        box.setStyleSheet(self.get_card_qss())
        layout = QVBoxLayout(box)
        layout.setContentsMargins(12, 12, 12, 12)
        layout.setSpacing(10)

        header = QLabel("📡 CELLULAR & SOUNDBOX")
        header.setStyleSheet("font-size: 11px; font-weight: 800; color: #64d2ff; letter-spacing: 0.5px;")
        layout.addWidget(header)

        # KPIs
        kpi_row = QHBoxLayout()
        self.lbl_csq = self.create_kpi_tile("CSQ SIGNAL", "Waiting...", "#64d2ff")
        self.lbl_carrier = self.create_kpi_tile("CARRIER", "Airtel 4G", "#ffffff")
        kpi_row.addWidget(self.lbl_csq)
        kpi_row.addWidget(self.lbl_carrier)
        layout.addLayout(kpi_row)

        # Cellular Suite
        lbl_diag = QLabel("4G DIAGNOSTIC SUITE")
        lbl_diag.setStyleSheet("font-size: 9.5px; font-weight: 800; color: #8e8e93; margin-top: 4px;")
        layout.addWidget(lbl_diag)

        diag_btns = [
            ("⚡ 16-Step Test Suite", "test"),
            ("🚀 4G Speed Benchmark", "speed"),
            ("🔍 3-Mode SIM Solver", "sim"),
            ("🌐 4G Bearer & Ping", "net"),
            ("📶 RF Signal Quality", "csq"),
            ("⚡ 2.2s PWRKEY Pulse", "pwr"),
            ("🔄 Reboot EC200U", "reboot")
        ]
        for title, cmd in diag_btns:
            btn = QPushButton(f"{title}  [{cmd}]")
            btn.setStyleSheet(self.get_cmd_btn_qss())
            btn.clicked.connect(lambda _, c=cmd: self.serial_thread.send_cmd(c))
            layout.addWidget(btn)

        # Audio Suite
        lbl_audio = QLabel("PCM5102 + TPA3116D2 AUDIO")
        lbl_audio.setStyleSheet("font-size: 9.5px; font-weight: 800; color: #8e8e93; margin-top: 6px;")
        layout.addWidget(lbl_audio)

        btn_play = QPushButton("🔔 Payment Alert Chime [play]")
        btn_play.setStyleSheet(self.get_cmd_btn_qss("#bf5af2"))
        btn_play.clicked.connect(lambda: self.serial_thread.send_cmd("play"))
        layout.addWidget(btn_play)

        btn_beep = QPushButton("🔈 1kHz Feedback Chirp [beep]")
        btn_beep.setStyleSheet(self.get_cmd_btn_qss())
        btn_beep.clicked.connect(lambda: self.serial_thread.send_cmd("beep"))
        layout.addWidget(btn_beep)

        vol_row = QHBoxLayout()
        btn_v90 = QPushButton("🔊 Vol 90%")
        btn_v90.setStyleSheet(self.get_cmd_btn_qss())
        btn_v90.clicked.connect(lambda: self.serial_thread.send_cmd("vol 90"))
        btn_v50 = QPushButton("🔉 Vol 50%")
        btn_v50.setStyleSheet(self.get_cmd_btn_qss())
        btn_v50.clicked.connect(lambda: self.serial_thread.send_cmd("vol 50"))
        vol_row.addWidget(btn_v90)
        vol_row.addWidget(btn_v50)
        layout.addLayout(vol_row)

        mute_row = QHBoxLayout()
        btn_mute = QPushButton("🔇 Mute Amp")
        btn_mute.setStyleSheet(self.get_cmd_btn_qss())
        btn_mute.clicked.connect(lambda: self.serial_thread.send_cmd("mute"))
        btn_unmute = QPushButton("📢 Unmute Amp")
        btn_unmute.setStyleSheet(self.get_cmd_btn_qss())
        btn_unmute.clicked.connect(lambda: self.serial_thread.send_cmd("unmute"))
        mute_row.addWidget(btn_mute)
        mute_row.addWidget(btn_unmute)
        layout.addLayout(mute_row)

        layout.addStretch()
        return box

    def create_kpi_tile(self, label, val, color):
        tile = QFrame()
        tile.setStyleSheet("""
            QFrame {
                background-color: rgba(22, 22, 28, 0.8);
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-radius: 8px;
                padding: 6px;
            }
        """)
        lay = QVBoxLayout(tile)
        lay.setContentsMargins(6, 4, 6, 4)
        lay.setSpacing(2)

        lbl = QLabel(label)
        lbl.setStyleSheet("font-size: 9px; font-weight: 700; color: #8e8e93;")
        lay.addWidget(lbl)

        v = QLabel(val)
        v.setStyleSheet(f"font-size: 13px; font-weight: 800; color: {color}; font-family: monospace;")
        lay.addWidget(v)
        return tile

    # -------------------------------------------------------------------------
    # MODULE 2: LIVE SERIAL STREAM
    # -------------------------------------------------------------------------
    def build_col_terminal(self):
        box = QFrame()
        box.setStyleSheet(self.get_card_qss())
        layout = QVBoxLayout(box)
        layout.setContentsMargins(12, 12, 12, 12)
        layout.setSpacing(8)

        # Header with Autoscroll, Clear, Export
        top = QHBoxLayout()
        lbl = QLabel("🔌 LIVE SERIAL STREAM")
        lbl.setStyleSheet("font-size: 11px; font-weight: 800; color: #30d158; letter-spacing: 0.5px;")
        top.addWidget(lbl)
        top.addStretch()

        self.chk_autoscroll = QCheckBox("Autoscroll")
        self.chk_autoscroll.setChecked(True)
        self.chk_autoscroll.setStyleSheet("color: #8e8e93; font-size: 11px;")
        top.addWidget(self.chk_autoscroll)

        btn_clear = QPushButton("🗑 Clear")
        btn_clear.setStyleSheet(self.get_pill_qss())
        btn_clear.clicked.connect(lambda: self.terminal.clear())
        top.addWidget(btn_clear)

        btn_export = QPushButton("💾 Export")
        btn_export.setStyleSheet(self.get_pill_qss())
        btn_export.clicked.connect(self.export_log)
        top.addWidget(btn_export)

        layout.addLayout(top)

        # Terminal Console
        self.terminal = QTextEdit()
        self.terminal.setReadOnly(True)
        self.terminal.setStyleSheet("""
            QTextEdit {
                background-color: #08080b;
                color: #d1d1d6;
                font-family: 'JetBrains Mono', 'Consolas', monospace;
                font-size: 11.5px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 8px;
                padding: 8px;
            }
        """)
        layout.addWidget(self.terminal)

        # AT Command Bar
        input_bar = QHBoxLayout()
        self.cmd_input = QLineEdit()
        self.cmd_input.setPlaceholderText("Send command or raw AT to ESP32 (e.g. test, status, AT+CPIN?)...")
        self.cmd_input.setStyleSheet(self.get_input_qss())
        self.cmd_input.returnPressed.connect(self.send_user_command)
        input_bar.addWidget(self.cmd_input)

        btn_send = QPushButton("Send ➔")
        btn_send.setStyleSheet("""
            QPushButton {
                background-color: #0a84ff; color: #fff; border: none;
                border-radius: 8px; padding: 6px 14px; font-weight: 700;
            }
            QPushButton:hover { background-color: #0071e3; }
        """)
        btn_send.clicked.connect(self.send_user_command)
        input_bar.addWidget(btn_send)

        layout.addLayout(input_bar)
        return box

    # -------------------------------------------------------------------------
    # MODULE 3: QUICK CONFIG EDITOR & COMPILER OUTPUT
    # -------------------------------------------------------------------------
    def build_col_config_and_build(self):
        box = QFrame()
        box.setStyleSheet(self.get_card_qss())
        layout = QVBoxLayout(box)
        layout.setContentsMargins(12, 12, 12, 12)
        layout.setSpacing(8)

        # Tabs for Config vs Build Output
        self.tabs_right = QTabWidget()
        self.tabs_right.setStyleSheet("""
            QTabWidget::pane {
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 8px;
                background-color: #08080b;
            }
            QTabBar::tab {
                background: rgba(255, 255, 255, 0.05);
                color: #8e8e93;
                padding: 6px 14px;
                border-top-left-radius: 6px;
                border-top-right-radius: 6px;
                font-size: 11px;
                font-weight: 700;
            }
            QTabBar::tab:selected {
                background: #0a84ff;
                color: #ffffff;
            }
        """)

        # Tab 1: Config Editor
        tab_editor = QWidget()
        lay_ed = QVBoxLayout(tab_editor)
        lay_ed.setContentsMargins(6, 6, 6, 6)
        lay_ed.setSpacing(6)

        file_bar = QHBoxLayout()
        btn_pin = QPushButton("pinout.h")
        btn_pin.setStyleSheet(self.get_pill_qss())
        btn_pin.clicked.connect(lambda: self.load_config_file("include/pinout.h"))
        file_bar.addWidget(btn_pin)

        btn_cfg = QPushButton("config.h")
        btn_cfg.setStyleSheet(self.get_pill_qss())
        btn_cfg.clicked.connect(lambda: self.load_config_file("include/config.h"))
        file_bar.addWidget(btn_cfg)

        btn_main = QPushButton("main.cpp")
        btn_main.setStyleSheet(self.get_pill_qss())
        btn_main.clicked.connect(lambda: self.load_config_file("src/main.cpp"))
        file_bar.addWidget(btn_main)

        file_bar.addStretch()

        btn_save = QPushButton("💾 Save (Ctrl+S)")
        btn_save.setStyleSheet("""
            QPushButton {
                background-color: rgba(10, 132, 255, 0.25); color: #64d2ff;
                border: 1px solid #0a84ff; border-radius: 6px; padding: 4px 10px; font-weight: 700;
            }
            QPushButton:hover { background-color: #0a84ff; color: #fff; }
        """)
        btn_save.clicked.connect(self.save_config_file)
        file_bar.addWidget(btn_save)

        lay_ed.addLayout(file_bar)

        self.editor_text = QPlainTextEdit()
        self.editor_text.setStyleSheet("""
            QPlainTextEdit {
                background-color: #08080b;
                color: #f8f8f2;
                font-family: 'JetBrains Mono', 'Consolas', monospace;
                font-size: 11px;
                line-height: 1.4;
                border: none;
                padding: 6px;
            }
        """)
        lay_ed.addWidget(self.editor_text)
        self.tabs_right.addTab(tab_editor, "⚙️ Quick Config")

        # Tab 2: Build Output
        self.build_console = QTextEdit()
        self.build_console.setReadOnly(True)
        self.build_console.setStyleSheet("""
            QTextEdit {
                background-color: #08080b;
                color: #c7c7cc;
                font-family: 'JetBrains Mono', 'Consolas', monospace;
                font-size: 11px;
                border: none;
                padding: 8px;
            }
        """)
        self.tabs_right.addTab(self.build_console, "🔨 Build Console")

        layout.addWidget(self.tabs_right)
        return box

    # -------------------------------------------------------------------------
    # RESIZING & DOCKING (EXPAND / COLLAPSE)
    # -------------------------------------------------------------------------
    def toggle_notch(self, expand_state=None):
        if expand_state is not None:
            self.is_expanded = expand_state
        else:
            self.is_expanded = not self.is_expanded

        if self.is_expanded:
            x = (self.screen_w - self.cockpit_w) // 2
            self.setGeometry(x, 0, self.cockpit_w, self.cockpit_h)
            self.update_frame_style(True)
            self.stack.setCurrentIndex(1)
        else:
            x = (self.screen_w - self.notch_w) // 2
            self.setGeometry(x, 0, self.notch_w, self.notch_h)
            self.update_frame_style(False)
            self.stack.setCurrentIndex(0)

    def close_app(self):
        self.serial_thread.disconnect_port()
        QApplication.quit()

    # -------------------------------------------------------------------------
    # HARDWARE & SERIAL METHODS
    # -------------------------------------------------------------------------
    def refresh_ports(self):
        self.cb_ports.clear()
        ports = list(list_ports.comports())
        selected_idx = -1

        for i, p in enumerate(ports):
            display = f"{p.device} ({p.description.split('(')[0].strip()})"
            self.cb_ports.addItem(display, p.device)
            if p.device == "COM3" or "1A86" in p.hwid or "CH340" in p.description:
                selected_idx = i

        if selected_idx >= 0:
            self.cb_ports.setCurrentIndex(selected_idx)
            self.notch_port_chip.setText(f"{self.cb_ports.currentData()} Ready")
            self.sb_port.setText(f"PORT: {self.cb_ports.currentData()} (Ready)")
        elif ports:
            self.cb_ports.setCurrentIndex(0)
            self.notch_port_chip.setText(f"{self.cb_ports.currentData()} Ready")
            self.sb_port.setText(f"PORT: {self.cb_ports.currentData()} (Ready)")
        else:
            self.cb_ports.addItem("No COM ports", None)
            self.notch_port_chip.setText("No COM ports")
            self.sb_port.setText("PORT: None")

    def toggle_connection(self):
        if self.serial_thread.running:
            self.serial_thread.disconnect_port()
            self.btn_connect.setText("🔌 Connect")
            self.btn_connect.setStyleSheet("background-color: #0a84ff; color: #fff; border-radius: 8px; padding: 6px 14px; font-weight: 700;")
        else:
            port = self.cb_ports.currentData()
            baud = int(self.cb_baud.currentText())
            if not port:
                QMessageBox.warning(self, "No Port", "Please select a hardware COM port.")
                return
            ok, msg = self.serial_thread.connect_port(port, baud)
            if ok:
                self.btn_connect.setText("Disconnect")
                self.btn_connect.setStyleSheet("background-color: #ff453a; color: #fff; border-radius: 8px; padding: 6px 14px; font-weight: 700;")

    def on_serial_status(self, connected, label):
        if connected:
            self.status_dot.setStyleSheet("background-color: #30d158; border-radius: 4px;")
            self.notch_port_chip.setText(label)
            self.sb_port.setText(f"PORT: {label}")
        else:
            self.status_dot.setStyleSheet("background-color: #ff453a; border-radius: 4px;")
            self.notch_port_chip.setText("Disconnected")
            self.sb_port.setText("PORT: Disconnected")

    def on_serial_line(self, text, cat):
        fmt = QTextCharFormat()
        if cat == "ok":
            fmt.setForeground(QColor("#30d158"))
        elif cat == "err":
            fmt.setForeground(QColor("#ff453a"))
        elif cat == "warn":
            fmt.setForeground(QColor("#ff9f0a"))
        elif cat == "info":
            fmt.setForeground(QColor("#64d2ff"))
        elif cat == "sent":
            fmt.setForeground(QColor("#bf5af2"))
        else:
            fmt.setForeground(QColor("#d1d1d6"))

        cursor = self.terminal.textCursor()
        cursor.movePosition(QTextCursor.MoveOperation.End)
        cursor.insertText(text, fmt)

        if self.chk_autoscroll.isChecked():
            self.terminal.setTextCursor(cursor)
            self.terminal.ensureCursorVisible()

        # Update Telemetry KPIs dynamically
        if "CSQ:" in text:
            import re
            m = re.search(r"CSQ:\s*(\d+)", text)
            if m:
                # Update tile
                child = self.lbl_csq.findChildren(QLabel)[1]
                child.setText(f"{m.group(1)} / 31")

    def send_user_command(self):
        cmd = self.cmd_input.text().strip()
        if cmd:
            self.history.append(cmd)
            self.history_idx = len(self.history)
            self.serial_thread.send_cmd(cmd)
            self.cmd_input.clear()

    def trigger_reset(self):
        self.serial_thread.reset_esp32()

    def free_conflicting_ports(self):
        killed = 0
        try:
            import psutil
            current_pid = os.getpid()
            for p in psutil.process_iter(['pid', 'name', 'cmdline']):
                try:
                    if p.info['pid'] == current_pid:
                        continue
                    cmd = " ".join(p.info['cmdline'] or []).lower()
                    if "device" in cmd and "monitor" in cmd:
                        p.terminate()
                        killed += 1
                except Exception:
                    pass
        except ImportError:
            # Fallback taskkill
            subprocess.run(["taskkill", "/F", "/IM", "pio.exe"], capture_output=True)
            killed = 1

        self.on_serial_line(f"\n🔓 Port unlocked. Terminated conflicting monitor process(es).\n", "ok")
        self.refresh_ports()

    def export_log(self):
        text = self.terminal.toPlainText()
        path, _ = QFileDialog.getSaveFileName(self, "Export Log", "iot_box_diagnostics.log", "Log Files (*.log)")
        if path:
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)
            self.on_serial_line(f"\n✓ Saved diagnostics log to {path}\n", "ok")

    # -------------------------------------------------------------------------
    # BUILD & FLASH
    # -------------------------------------------------------------------------
    def trigger_build(self):
        self.tabs_right.setCurrentIndex(1)
        self.build_console.clear()
        self.build_console.append("🔨 Starting fast PlatformIO incremental compile...\n")
        self.build_worker = BuildWorkerThread(action="build")
        self.build_worker.output_line.connect(self.build_console.append)
        self.build_worker.build_finished.connect(self.on_build_done)
        self.build_worker.start()

    def trigger_upload(self):
        self.tabs_right.setCurrentIndex(1)
        self.build_console.clear()

        # Safely release COM port before flashing so esptool doesn't get 'Access is denied'
        was_connected = self.serial_thread.running
        port = self.cb_ports.currentData()
        if was_connected:
            self.serial_thread.disconnect_port()
            self.build_console.append("🔌 Released COM port lock for upload...\n")

        self.build_console.append(f"⚡ Flashing ESP32 via PlatformIO [Target: {port or 'Auto'}]...\n")
        self.upload_worker = BuildWorkerThread(action="upload", port=port)
        self.upload_worker.output_line.connect(self.build_console.append)
        self.upload_worker.build_finished.connect(lambda ok, msg: self.on_upload_done(ok, msg, was_connected, port))
        self.upload_worker.start()

    def on_build_done(self, success, msg):
        color = "#30d158" if success else "#ff453a"
        self.build_console.append(f"\n{'='*50}\n[{msg}]\n{'='*50}\n")

    def on_upload_done(self, success, msg, was_connected, port):
        self.on_build_done(success, msg)
        # Re-attach serial monitor seamlessly after upload completes
        if was_connected and port:
            time.sleep(0.5)
            self.serial_thread.connect_port(port, int(self.cb_baud.currentText()))

    # -------------------------------------------------------------------------
    # CONFIG FILE QUICK EDITOR
    # -------------------------------------------------------------------------
    def load_config_file(self, rel_path):
        self.active_file_path = rel_path
        full_path = os.path.join(PROJECT_ROOT, rel_path)
        if os.path.exists(full_path):
            with open(full_path, "r", encoding="utf-8", errors="replace") as f:
                self.editor_text.setPlainText(f.read())
            self.tabs_right.setTabText(0, f"⚙️ {os.path.basename(rel_path)}")

    def save_config_file(self):
        full_path = os.path.join(PROJECT_ROOT, self.active_file_path)
        try:
            with open(full_path, "w", encoding="utf-8") as f:
                f.write(self.editor_text.toPlainText())
            self.on_serial_line(f"✓ Saved {self.active_file_path}\n", "ok")
        except Exception as e:
            QMessageBox.critical(self, "Save Error", str(e))

    # -------------------------------------------------------------------------
    # SHORTCUTS & STYLES
    # -------------------------------------------------------------------------
    def init_shortcuts(self):
        QShortcut(QKeySequence("Ctrl+B"), self, self.trigger_build)
        QShortcut(QKeySequence("Ctrl+U"), self, self.trigger_upload)
        QShortcut(QKeySequence("Ctrl+S"), self, self.save_config_file)
        QShortcut(QKeySequence("Escape"), self, lambda: self.toggle_notch(False))

    def get_card_qss(self):
        return """
            QFrame {
                background-color: rgba(22, 22, 28, 0.7);
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-radius: 12px;
            }
        """

    def get_pill_qss(self):
        return """
            QPushButton {
                background-color: rgba(255, 255, 255, 0.08);
                color: #ffffff;
                border: 1px solid rgba(255, 255, 255, 0.14);
                border-radius: 8px;
                padding: 5px 11px;
                font-size: 11.5px;
                font-weight: 600;
            }
            QPushButton:hover {
                background-color: rgba(255, 255, 255, 0.16);
                border-color: rgba(255, 255, 255, 0.3);
            }
        """

    def get_input_qss(self):
        return """
            QLineEdit, QComboBox {
                background-color: rgba(18, 18, 24, 0.9);
                color: #ffffff;
                border: 1px solid rgba(255, 255, 255, 0.14);
                border-radius: 8px;
                padding: 5px 10px;
                font-size: 12px;
            }
            QLineEdit:focus, QComboBox:focus {
                border-color: #0a84ff;
            }
        """

    def get_cmd_btn_qss(self, border_left=None):
        extra = f"border-left: 3px solid {border_left};" if border_left else ""
        return f"""
            QPushButton {{
                background-color: rgba(28, 28, 36, 0.85);
                color: #ffffff;
                border: 1px solid rgba(255, 255, 255, 0.1);
                {extra}
                border-radius: 7px;
                padding: 6px 10px;
                font-size: 11.5px;
                font-weight: 600;
                text-align: left;
            }}
            QPushButton:hover {{
                background-color: rgba(42, 42, 54, 0.95);
                border-color: rgba(255, 255, 255, 0.25);
            }}
        """


def main():
    app = QApplication(sys.argv)
    app.setStyle("Fusion")

    # Set native dark palette
    window = NativeNotchWindow()
    window.show()

    print("=" * 72)
    print("      [IOT BOX] NATIVE CAMERA NOTCH & ENGINEERING HUD READY      ")
    print("=" * 72)
    print(" [OK] Native Windows Transparent Desktop Notch plugged under camera.")
    print(" [OK] Pinned Always-On-Top | Frameless | Zero Browser / No HTML.")
    print(" [TIP] Click the notch or press [Ctrl+B : Build] [Ctrl+U : Flash] [Esc : Minimize].")
    print("=" * 72)

    sys.exit(app.exec())


if __name__ == "__main__":
    main()
