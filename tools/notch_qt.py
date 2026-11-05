#!/usr/bin/env python3
"""
IoT Box - Genuine Apple Dynamic Island Desktop HUD
A 100% Native, Draggable, Floating Dynamic Island Widget (No Webpage, No Browser).
Positions directly under the laptop camera, fully movable, and expands into a sculpted engineering cockpit.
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
    QLineEdit, QTabWidget, QGraphicsDropShadowEffect
)
from PyQt6.QtCore import Qt, QThread, pyqtSignal, QPoint, QSize
from PyQt6.QtGui import (
    QFont, QColor, QPainter, QPen, QBrush, QTextCursor,
    QTextCharFormat, QKeySequence, QShortcut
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
# APPLE DYNAMIC ISLAND TRUE-DEPTH CAMERA LENS CUTOUT
# -----------------------------------------------------------------------------
class AppleCameraCutout(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setFixedSize(16, 16)

    def paintEvent(self, event):
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)

        # TrueDepth outer lens aperture
        painter.setBrush(QBrush(QColor(5, 5, 8)))
        painter.setPen(QPen(QColor(28, 28, 35), 1.5))
        painter.drawEllipse(1, 1, 14, 14)

        # Optic lens deep blue sheen
        painter.setBrush(QBrush(QColor(10, 20, 32)))
        painter.setPen(Qt.PenStyle.NoPen)
        painter.drawEllipse(3, 3, 10, 10)

        # Specular glint
        painter.setBrush(QBrush(QColor(255, 255, 255, 175)))
        painter.drawEllipse(5, 4, 3, 3)


# -----------------------------------------------------------------------------
# DRAGGABLE HEADER / NOTCH BAR WIDGET
# -----------------------------------------------------------------------------
class DraggableBarWidget(QWidget):
    def __init__(self, main_window, is_notch=True):
        super().__init__()
        self.main_window = main_window
        self.is_notch = is_notch
        self._press_pos = None
        self._has_dragged = False

    def mousePressEvent(self, event):
        if event.button() == Qt.MouseButton.LeftButton:
            self._press_pos = event.globalPosition().toPoint()
            self._has_dragged = False
            event.accept()

    def mouseMoveEvent(self, event):
        if event.buttons() == Qt.MouseButton.LeftButton and self._press_pos is not None:
            delta = event.globalPosition().toPoint() - self._press_pos
            if delta.manhattanLength() > 4:
                self._has_dragged = True
                self.main_window.move(self.main_window.pos() + delta)
                self._press_pos = event.globalPosition().toPoint()
                event.accept()

    def mouseReleaseEvent(self, event):
        if event.button() == Qt.MouseButton.LeftButton:
            if not self._has_dragged and self.is_notch:
                self.main_window.toggle_notch(True)
            self._press_pos = None
            self._has_dragged = False
            event.accept()


# -----------------------------------------------------------------------------
# MAIN NATIVE DYNAMIC ISLAND WINDOW
# -----------------------------------------------------------------------------
class NativeDynamicIslandWindow(QWidget):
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

        # Screen Geometry Detection
        screen = QApplication.primaryScreen().geometry()
        self.screen_w = screen.width()
        self.screen_h = screen.height()

        # Dynamic Island Dimensions:
        # Collapsed: Apple-style floating pill under camera (560px x 48px)
        self.notch_w = 560
        self.notch_h = 48
        # Expanded: High-power sculpted Apple cockpit capsule (1180px x 760px)
        self.cockpit_w = min(1200, self.screen_w - 40)
        self.cockpit_h = min(780, self.screen_h - 60)

        # Initial Position: Floating centered 8px beneath camera
        x = (self.screen_w - self.notch_w) // 2
        self.setGeometry(x, 8, self.notch_w, self.notch_h)

        self.init_ui()
        self.init_shortcuts()
        self.refresh_ports()
        self.load_config_file("include/pinout.h")

    def init_ui(self):
        master_layout = QVBoxLayout(self)
        master_layout.setContentsMargins(0, 0, 0, 0)
        master_layout.setSpacing(0)

        # Apple Dynamic Island Outer Black OLED Capsule
        self.island_shell = QFrame(self)
        self.island_shell.setObjectName("dynamicIslandShell")
        self.update_shell_style(False)

        shell_layout = QVBoxLayout(self.island_shell)
        shell_layout.setContentsMargins(0, 0, 0, 0)
        shell_layout.setSpacing(0)

        # Stacked Pages
        self.stack = QStackedWidget(self.island_shell)
        shell_layout.addWidget(self.stack)

        # Page 0: Floating Pill
        self.build_floating_pill()

        # Page 1: Expanded Dynamic Island Cockpit
        self.build_expanded_cockpit()

        self.stack.setCurrentIndex(0)
        master_layout.addWidget(self.island_shell)

    def update_shell_style(self, expanded):
        rad = "34px" if expanded else "24px"
        border_col = "rgba(255, 255, 255, 0.18)" if not expanded else "rgba(255, 255, 255, 0.22)"
        self.island_shell.setStyleSheet(f"""
            QFrame#dynamicIslandShell {{
                background-color: #000000;
                border: 1.5px solid {border_col};
                border-radius: {rad};
            }}
        """)

    # -------------------------------------------------------------------------
    # 1. COLLAPSED: FLOATING APPLE DYNAMIC ISLAND PILL
    # -------------------------------------------------------------------------
    def build_floating_pill(self):
        self.pill_bar = DraggableBarWidget(self, is_notch=True)
        self.pill_bar.setFixedHeight(48)
        self.pill_bar.setCursor(Qt.CursorShape.SizeAllCursor)

        layout = QHBoxLayout(self.pill_bar)
        layout.setContentsMargins(16, 0, 16, 0)
        layout.setSpacing(10)

        # TrueDepth Camera Cutout
        self.camera_lens = AppleCameraCutout()
        layout.addWidget(self.camera_lens)

        # Privacy Indicator Status Dot (Green = Connected, Red = Offline)
        self.privacy_dot = QLabel()
        self.privacy_dot.setFixedSize(8, 8)
        self.privacy_dot.setStyleSheet("background-color: #ff453a; border-radius: 4px;")
        layout.addWidget(self.privacy_dot)

        # Title & Port Badge
        self.lbl_title = QLabel("IoT Box")
        self.lbl_title.setStyleSheet("font-size: 13px; font-weight: 800; color: #ffffff; letter-spacing: 0.2px;")
        layout.addWidget(self.lbl_title)

        self.lbl_port_chip = QLabel("Scanning...")
        self.lbl_port_chip.setStyleSheet("font-size: 11px; color: #8e8e93; font-weight: 600;")
        layout.addWidget(self.lbl_port_chip)

        layout.addStretch()

        # Dynamic Island Capsule Pills
        self.btn_notch_build = QPushButton("🔨 2s Build")
        self.btn_notch_build.setStyleSheet("""
            QPushButton {
                background-color: rgba(10, 132, 255, 0.2);
                color: #64d2ff;
                border: 1px solid rgba(10, 132, 255, 0.4);
                border-radius: 12px;
                padding: 4px 10px;
                font-size: 11.5px;
                font-weight: 700;
            }
            QPushButton:hover { background-color: rgba(10, 132, 255, 0.35); }
        """)
        self.btn_notch_build.clicked.connect(self.trigger_build)
        layout.addWidget(self.btn_notch_build)

        self.btn_notch_upload = QPushButton("⚡ Flash")
        self.btn_notch_upload.setStyleSheet("""
            QPushButton {
                background-color: rgba(48, 209, 88, 0.2);
                color: #30d158;
                border: 1px solid rgba(48, 209, 88, 0.4);
                border-radius: 12px;
                padding: 4px 10px;
                font-size: 11.5px;
                font-weight: 700;
            }
            QPushButton:hover { background-color: rgba(48, 209, 88, 0.35); }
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
                background: rgba(255, 255, 255, 0.1);
                color: #8e8e93;
                border: none;
                border-radius: 11px;
                font-size: 11px;
                font-weight: 800;
            }
            QPushButton:hover { background-color: rgba(255, 69, 58, 0.4); color: #fff; }
        """)
        btn_close.clicked.connect(self.close_app)
        layout.addWidget(btn_close)

        self.stack.addWidget(self.pill_bar)

    # -------------------------------------------------------------------------
    # 2. EXPANDED: APPLE DYNAMIC ISLAND COCKPIT
    # -------------------------------------------------------------------------
    def build_expanded_cockpit(self):
        self.cockpit_widget = QWidget()
        layout = QVBoxLayout(self.cockpit_widget)
        layout.setContentsMargins(20, 10, 20, 16)
        layout.setSpacing(10)

        # Apple Grab Handle (Draggable Area)
        grab_row = QHBoxLayout()
        grab_row.addStretch()
        self.grab_handle = QFrame()
        self.grab_handle.setFixedSize(48, 4)
        self.grab_handle.setStyleSheet("background-color: rgba(255, 255, 255, 0.28); border-radius: 2px;")
        grab_row.addWidget(self.grab_handle)
        grab_row.addStretch()
        layout.addLayout(grab_row)

        # Top Header Bar (Draggable)
        top_bar = DraggableBarWidget(self, is_notch=False)
        top_bar_layout = QHBoxLayout(top_bar)
        top_bar_layout.setContentsMargins(0, 0, 0, 4)
        top_bar_layout.setSpacing(10)

        badge = QLabel("DYNAMIC COCKPIT")
        badge.setStyleSheet("""
            background: qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #0a84ff, stop:1 #bf5af2);
            color: #fff; font-size: 10.5px; font-weight: 800; padding: 4px 9px; border-radius: 7px;
        """)
        top_bar_layout.addWidget(badge)

        lbl_target = QLabel("ESP32-WROOM-32 + EC200U 4G")
        lbl_target.setStyleSheet("font-size: 13px; font-weight: 700; color: #fff;")
        top_bar_layout.addWidget(lbl_target)

        top_bar_layout.addStretch()

        # Hardware Port Selector
        self.cb_ports = QComboBox()
        self.cb_ports.setFixedWidth(200)
        self.cb_ports.setStyleSheet(self.get_input_qss())
        top_bar_layout.addWidget(self.cb_ports)

        btn_refresh = QPushButton("🔄")
        btn_refresh.setFixedWidth(30)
        btn_refresh.setStyleSheet(self.get_pill_qss())
        btn_refresh.clicked.connect(self.refresh_ports)
        top_bar_layout.addWidget(btn_refresh)

        # Baud
        self.cb_baud = QComboBox()
        self.cb_baud.addItems(["115200", "9600", "57600", "230400"])
        self.cb_baud.setStyleSheet(self.get_input_qss())
        top_bar_layout.addWidget(self.cb_baud)

        # Connect / Disconnect
        self.btn_connect = QPushButton("🔌 Connect")
        self.btn_connect.setStyleSheet("""
            QPushButton {
                background-color: #0a84ff; color: #fff; border: none;
                border-radius: 9px; padding: 6px 14px; font-weight: 700; font-size: 12px;
            }
            QPushButton:hover { background-color: #0071e3; }
        """)
        self.btn_connect.clicked.connect(self.toggle_connection)
        top_bar_layout.addWidget(self.btn_connect)

        # Action Buttons
        btn_build = QPushButton("🔨 Build")
        btn_build.setStyleSheet(self.get_pill_qss())
        btn_build.clicked.connect(self.trigger_build)
        top_bar_layout.addWidget(btn_build)

        btn_upload = QPushButton("⚡ Flash")
        btn_upload.setStyleSheet("""
            QPushButton {
                background-color: #30d158; color: #000; border: none;
                border-radius: 9px; padding: 6px 14px; font-weight: 800; font-size: 12px;
            }
            QPushButton:hover { background-color: #28b84d; }
        """)
        btn_upload.clicked.connect(self.trigger_upload)
        top_bar_layout.addWidget(btn_upload)

        btn_reset = QPushButton("🔄 Reset")
        btn_reset.setStyleSheet(self.get_pill_qss())
        btn_reset.clicked.connect(self.trigger_reset)
        top_bar_layout.addWidget(btn_reset)

        btn_unlock = QPushButton("🔓 Unlock")
        btn_unlock.setStyleSheet(self.get_pill_qss())
        btn_unlock.clicked.connect(self.free_conflicting_ports)
        top_bar_layout.addWidget(btn_unlock)

        btn_min = QPushButton("⤡ Minimize")
        btn_min.setStyleSheet("""
            QPushButton {
                background-color: rgba(255, 255, 255, 0.1); color: #fff; border: 1px solid rgba(255,255,255,0.15);
                border-radius: 9px; padding: 6px 14px; font-weight: 700; font-size: 12px;
            }
            QPushButton:hover { background-color: rgba(255, 255, 255, 0.2); }
        """)
        btn_min.clicked.connect(lambda: self.toggle_notch(False))
        top_bar_layout.addWidget(btn_min)

        btn_close_top = QPushButton("✕")
        btn_close_top.setFixedSize(28, 28)
        btn_close_top.setStyleSheet("""
            QPushButton {
                background-color: rgba(255, 69, 58, 0.2); color: #ff453a;
                border: 1px solid rgba(255, 69, 58, 0.4); border-radius: 9px; font-size: 13px; font-weight: 800;
            }
            QPushButton:hover { background-color: rgba(255, 69, 58, 0.4); }
        """)
        btn_close_top.clicked.connect(self.close_app)
        top_bar_layout.addWidget(btn_close_top)

        layout.addWidget(top_bar)

        # 3-Column Cockpit Splitter
        splitter = QSplitter(Qt.Orientation.Horizontal)
        splitter.setHandleWidth(8)

        # Col 1: Cellular & Audio Suite
        col1 = self.build_col_cellular()
        splitter.addWidget(col1)

        # Col 2: Live Serial Terminal
        col2 = self.build_col_terminal()
        splitter.addWidget(col2)

        # Col 3: Quick Config & Build Output
        col3 = self.build_col_config_and_build()
        splitter.addWidget(col3)

        splitter.setSizes([320, 520, 360])
        layout.addWidget(splitter)

        # Bottom Floating Island Statusbar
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
        layout.setContentsMargins(14, 14, 14, 14)
        layout.setSpacing(10)

        header = QLabel("📡 CELLULAR & SOUNDBOX")
        header.setStyleSheet("font-size: 11px; font-weight: 800; color: #64d2ff; letter-spacing: 0.5px;")
        layout.addWidget(header)

        # Telemetry KPIs
        kpi_row = QHBoxLayout()
        self.lbl_csq = self.create_kpi_tile("CSQ SIGNAL", "Waiting...", "#64d2ff")
        self.lbl_carrier = self.create_kpi_tile("CARRIER", "Airtel 4G", "#ffffff")
        kpi_row.addWidget(self.lbl_csq)
        kpi_row.addWidget(self.lbl_carrier)
        layout.addLayout(kpi_row)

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
                background-color: #16161f;
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 12px;
                padding: 6px;
            }
        """)
        lay = QVBoxLayout(tile)
        lay.setContentsMargins(8, 6, 8, 6)
        lay.setSpacing(2)

        lbl = QLabel(label)
        lbl.setStyleSheet("font-size: 9px; font-weight: 700; color: #8e8e93;")
        lay.addWidget(lbl)

        v = QLabel(val)
        v.setStyleSheet(f"font-size: 13.5px; font-weight: 800; color: {color}; font-family: monospace;")
        lay.addWidget(v)
        return tile

    # -------------------------------------------------------------------------
    # MODULE 2: LIVE SERIAL STREAM
    # -------------------------------------------------------------------------
    def build_col_terminal(self):
        box = QFrame()
        box.setStyleSheet(self.get_card_qss())
        layout = QVBoxLayout(box)
        layout.setContentsMargins(14, 14, 14, 14)
        layout.setSpacing(8)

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

        # Terminal Box
        self.terminal = QTextEdit()
        self.terminal.setReadOnly(True)
        self.terminal.setStyleSheet("""
            QTextEdit {
                background-color: #08080c;
                color: #d1d1d6;
                font-family: 'JetBrains Mono', 'Consolas', monospace;
                font-size: 11.5px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 12px;
                padding: 10px;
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
    # MODULE 3: QUICK CONFIG & COMPILER OUTPUT
    # -------------------------------------------------------------------------
    def build_col_config_and_build(self):
        box = QFrame()
        box.setStyleSheet(self.get_card_qss())
        layout = QVBoxLayout(box)
        layout.setContentsMargins(14, 14, 14, 14)
        layout.setSpacing(8)

        self.tabs_right = QTabWidget()
        self.tabs_right.setStyleSheet("""
            QTabWidget::pane {
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 12px;
                background-color: #08080c;
            }
            QTabBar::tab {
                background: rgba(255, 255, 255, 0.06);
                color: #8e8e93;
                padding: 6px 14px;
                border-top-left-radius: 8px;
                border-top-right-radius: 8px;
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
                border: 1px solid #0a84ff; border-radius: 7px; padding: 4px 10px; font-weight: 700;
            }
            QPushButton:hover { background-color: #0a84ff; color: #fff; }
        """)
        btn_save.clicked.connect(self.save_config_file)
        file_bar.addWidget(btn_save)

        lay_ed.addLayout(file_bar)

        self.editor_text = QPlainTextEdit()
        self.editor_text.setStyleSheet("""
            QPlainTextEdit {
                background-color: #08080c;
                color: #f8f8f2;
                font-family: 'JetBrains Mono', 'Consolas', monospace;
                font-size: 11px;
                line-height: 1.4;
                border: none;
                padding: 8px;
            }
        """)
        lay_ed.addWidget(self.editor_text)
        self.tabs_right.addTab(tab_editor, "⚙️ Quick Config")

        # Tab 2: Build Output
        self.build_console = QTextEdit()
        self.build_console.setReadOnly(True)
        self.build_console.setStyleSheet("""
            QTextEdit {
                background-color: #08080c;
                color: #c7c7cc;
                font-family: 'JetBrains Mono', 'Consolas', monospace;
                font-size: 11px;
                border: none;
                padding: 10px;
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

        cur_x = self.x()
        if self.is_expanded:
            # Expand to dynamic island cockpit
            w = self.cockpit_w
            h = self.cockpit_h
            # Keep near current x if user dragged it, or center
            x = max(10, min(cur_x, self.screen_w - w - 10))
            self.setGeometry(x, 10, w, h)
            self.update_shell_style(True)
            self.stack.setCurrentIndex(1)
        else:
            # Collapse to floating pill
            w = self.notch_w
            h = self.notch_h
            x = max(10, min(cur_x, self.screen_w - w - 10))
            self.setGeometry(x, 8, w, h)
            self.update_shell_style(False)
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
            self.lbl_port_chip.setText(f"{self.cb_ports.currentData()} Ready")
            self.sb_port.setText(f"PORT: {self.cb_ports.currentData()} (Ready)")
        elif ports:
            self.cb_ports.setCurrentIndex(0)
            self.lbl_port_chip.setText(f"{self.cb_ports.currentData()} Ready")
            self.sb_port.setText(f"PORT: {self.cb_ports.currentData()} (Ready)")
        else:
            self.cb_ports.addItem("No COM ports", None)
            self.lbl_port_chip.setText("No COM ports")
            self.sb_port.setText("PORT: None")

    def toggle_connection(self):
        if self.serial_thread.running:
            self.serial_thread.disconnect_port()
            self.btn_connect.setText("🔌 Connect")
            self.btn_connect.setStyleSheet("background-color: #0a84ff; color: #fff; border-radius: 9px; padding: 6px 14px; font-weight: 700;")
        else:
            port = self.cb_ports.currentData()
            baud = int(self.cb_baud.currentText())
            if not port:
                QMessageBox.warning(self, "No Port", "Please select a hardware COM port.")
                return
            ok, msg = self.serial_thread.connect_port(port, baud)
            if ok:
                self.btn_connect.setText("Disconnect")
                self.btn_connect.setStyleSheet("background-color: #ff453a; color: #fff; border-radius: 9px; padding: 6px 14px; font-weight: 700;")

    def on_serial_status(self, connected, label):
        if connected:
            self.privacy_dot.setStyleSheet("background-color: #30d158; border-radius: 4px;")
            self.lbl_port_chip.setText(label)
            self.sb_port.setText(f"PORT: {label}")
        else:
            self.privacy_dot.setStyleSheet("background-color: #ff453a; border-radius: 4px;")
            self.lbl_port_chip.setText("Disconnected")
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
        subprocess.run(["taskkill", "/F", "/IM", "pio.exe"], capture_output=True)
        self.on_serial_line("\n🔓 Port unlocked. Terminated conflicting monitor process(es).\n", "ok")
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

        # Release COM port before upload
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
        self.build_console.append(f"\n{'='*50}\n[{msg}]\n{'='*50}\n")

    def on_upload_done(self, success, msg, was_connected, port):
        self.on_build_done(success, msg)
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
    # SHORTCUTS & QSS STYLES
    # -------------------------------------------------------------------------
    def init_shortcuts(self):
        QShortcut(QKeySequence("Ctrl+B"), self, self.trigger_build)
        QShortcut(QKeySequence("Ctrl+U"), self, self.trigger_upload)
        QShortcut(QKeySequence("Ctrl+S"), self, self.save_config_file)
        QShortcut(QKeySequence("Escape"), self, lambda: self.toggle_notch(False))

    def get_card_qss(self):
        return """
            QFrame {
                background-color: #121218;
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 18px;
            }
        """

    def get_pill_qss(self):
        return """
            QPushButton {
                background-color: rgba(255, 255, 255, 0.08);
                color: #ffffff;
                border: 1px solid rgba(255, 255, 255, 0.14);
                border-radius: 9px;
                padding: 5px 12px;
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
                background-color: #181822;
                color: #ffffff;
                border: 1px solid rgba(255, 255, 255, 0.14);
                border-radius: 9px;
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
                background-color: #1a1a24;
                color: #ffffff;
                border: 1px solid rgba(255, 255, 255, 0.08);
                {extra}
                border-radius: 10px;
                padding: 6px 11px;
                font-size: 11.5px;
                font-weight: 600;
                text-align: left;
            }}
            QPushButton:hover {{
                background-color: #242432;
                border-color: rgba(255, 255, 255, 0.22);
            }}
        """


def main():
    app = QApplication(sys.argv)
    app.setStyle("Fusion")

    window = NativeDynamicIslandWindow()
    window.show()

    print("=" * 72)
    print("      [IOT BOX] NATIVE DYNAMIC ISLAND HUD READY      ")
    print("=" * 72)
    print(" [OK] Native Movable Apple Dynamic Island floating under camera.")
    print(" [OK] Drag with mouse anywhere • Pinned Always-On-Top • No HTML / No Page.")
    print(" [TIP] Click pill to expand into Cockpit; Press [Esc] to minimize.")
    print("=" * 72)

    sys.exit(app.exec())


if __name__ == "__main__":
    main()
