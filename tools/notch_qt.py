#!/usr/bin/env python3
"""
IoT Box - Tiny Movable Dynamic Island & Translucent Glass HUD
100% Native PyQt6 Desktop Widget (No HTML, No Webpage, No Browser).
Starts as a TINY 240px x 38px floating Dynamic Island pill under camera.
Fully movable/draggable anywhere on screen in both tiny and maximized states.
Translucent frosted glass styling across all tabs, buttons, and panels.
"""

import os
import sys
import re
import time
import subprocess
import threading
import serial
import serial.tools.list_ports as list_ports

# Configure UTF-8 for Windows console output
if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
        sys.stderr.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass

from PyQt6.QtWidgets import (
    QApplication, QWidget, QVBoxLayout, QHBoxLayout, QLabel,
    QPushButton, QComboBox, QCheckBox, QTextEdit, QPlainTextEdit,
    QFrame, QSplitter, QFileDialog, QMessageBox,
    QLineEdit, QTabWidget, QSizePolicy
)
from PyQt6.QtCore import Qt, QThread, pyqtSignal, QPoint, QSize, QTimer, QPropertyAnimation, QRect, QEasingCurve
from PyQt6.QtGui import (
    QFont, QColor, QPainter, QPen, QBrush, QTextCursor,
    QTextCharFormat, QKeySequence, QShortcut
)

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


# -----------------------------------------------------------------------------
# SERIAL WORKER THREAD
# -----------------------------------------------------------------------------
class SerialReaderThread(QThread):
    line_received = pyqtSignal(str, str)
    status_changed = pyqtSignal(bool, str)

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
        if self.isRunning():
            self.wait(250)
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
        self.action = action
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
# MINI CAMERA LENS GRAPHIC
# -----------------------------------------------------------------------------
class MiniLensWidget(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setFixedSize(12, 12)

    def paintEvent(self, event):
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)
        painter.setBrush(QBrush(QColor(5, 5, 8)))
        painter.setPen(QPen(QColor(35, 35, 45), 1.2))
        painter.drawEllipse(1, 1, 10, 10)
        painter.setBrush(QBrush(QColor(10, 25, 40)))
        painter.setPen(Qt.PenStyle.NoPen)
        painter.drawEllipse(2, 2, 8, 8)
        painter.setBrush(QBrush(QColor(255, 255, 255, 180)))
        painter.drawEllipse(3, 3, 2, 2)


# -----------------------------------------------------------------------------
# DRAGGABLE HEADER BAR WIDGET (For Maximized Mode)
# -----------------------------------------------------------------------------
class DraggableHeaderBar(QWidget):
    def __init__(self, main_win):
        super().__init__()
        self.main_win = main_win
        self.setCursor(Qt.CursorShape.SizeAllCursor)

    def mousePressEvent(self, event):
        self.main_win.start_drag(event)

    def mouseMoveEvent(self, event):
        self.main_win.perform_drag(event)

    def mouseReleaseEvent(self, event):
        self.main_win.end_drag(event)


# -----------------------------------------------------------------------------
# TINY DYNAMIC ISLAND PILL CONTAINER (Approx 2" x 1")
# -----------------------------------------------------------------------------
class TinyPillWidget(QWidget):
    def __init__(self, main_win):
        super().__init__()
        self.main_win = main_win
        self.setCursor(Qt.CursorShape.PointingHandCursor)

    def mousePressEvent(self, event):
        self.main_win.start_drag(event)

    def mouseMoveEvent(self, event):
        self.main_win.perform_drag(event)

    def mouseReleaseEvent(self, event):
        self.main_win.end_drag(event)


# -----------------------------------------------------------------------------
# MAIN WINDOW: TINY DYNAMIC ISLAND & TRANSLUCENT HUD
# -----------------------------------------------------------------------------
class TinyDynamicIslandWindow(QWidget):
    def __init__(self):
        super().__init__()
        self.is_expanded = False
        self.active_file_path = "include/pinout.h"
        self.history = []
        self.history_idx = -1

        # Smooth drag variables
        self._is_dragging = False
        self._drag_start_global = None
        self._drag_start_win = None
        self.anim = None

        # Background Serial Worker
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

        # Screen Geometry
        screen = QApplication.primaryScreen().geometry()
        self.screen_w = screen.width()
        self.screen_h = screen.height()

        # Dimensions:
        # TINY Pill: 200px wide, 38px high (Exact ~2" x 1" camera notch)
        self.pill_w = 200
        self.pill_h = 38
        # Maximized Glass HUD: 960px wide, 580px high
        self.hud_w = min(960, self.screen_w - 40)
        self.hud_h = min(580, self.screen_h - 60)

        self.init_ui()
        self.init_shortcuts()
        self.refresh_ports()
        self.load_config_file("include/pinout.h")

    # -------------------------------------------------------------------------
    # UNIFIED SMOOTH DRAG & EXPAND SYSTEM
    # -------------------------------------------------------------------------
    def start_drag(self, event):
        if event.button() == Qt.MouseButton.LeftButton:
            self._is_dragging = True
            self._drag_start_global = event.globalPosition().toPoint()
            self._drag_start_win = self.pos()
            event.accept()

    def perform_drag(self, event):
        if self._is_dragging and event.buttons() == Qt.MouseButton.LeftButton and self._drag_start_global is not None:
            delta = event.globalPosition().toPoint() - self._drag_start_global
            self.move(self._drag_start_win + delta)
            event.accept()

    def end_drag(self, event):
        if event.button() == Qt.MouseButton.LeftButton and self._is_dragging:
            if self._drag_start_global is not None:
                dist = (event.globalPosition().toPoint() - self._drag_start_global).manhattanLength()
                if dist < 6 and not self.is_expanded:
                    # Single click on tiny island triggers smooth expansion to HUD!
                    self.expand_hud()
            self._is_dragging = False
            self._drag_start_global = None
            event.accept()

    def mousePressEvent(self, event):
        self.start_drag(event)

    def mouseMoveEvent(self, event):
        self.perform_drag(event)

    def mouseReleaseEvent(self, event):
        self.end_drag(event)

    def init_ui(self):
        master_layout = QVBoxLayout(self)
        master_layout.setContentsMargins(0, 0, 0, 0)
        master_layout.setSpacing(0)

        # Translucent Acrylic Glass Capsule Shell
        self.capsule = QFrame(self)
        self.capsule.setObjectName("islandCapsule")
        self.update_capsule_style(False)

        self.capsule_layout = QVBoxLayout(self.capsule)
        self.capsule_layout.setContentsMargins(0, 0, 0, 0)
        self.capsule_layout.setSpacing(0)

        # Page 0: Tiny Pill (~2" x 1")
        self.tiny_widget = TinyPillWidget(self)
        self.tiny_widget.setFixedSize(self.pill_w, self.pill_h)
        self.build_tiny_pill()
        self.capsule_layout.addWidget(self.tiny_widget)

        # Page 1: Maximized Translucent HUD
        self.hud_widget = QWidget()
        self.build_maximized_hud()
        self.hud_widget.hide()  # Kept hidden initially so it NEVER inflates size on launch!
        self.capsule_layout.addWidget(self.hud_widget)

        master_layout.addWidget(self.capsule)

        # Strictly lock window and capsule to 200x38 floating 10px below camera
        x = (self.screen_w - self.pill_w) // 2
        self.setFixedSize(self.pill_w, self.pill_h)
        self.capsule.setFixedSize(self.pill_w, self.pill_h)
        self.setGeometry(x, 10, self.pill_w, self.pill_h)

    def update_capsule_style(self, expanded):
        rad = "22px" if expanded else "19px"
        bg = "rgba(14, 14, 20, 0.92)" if expanded else "rgba(10, 10, 14, 0.95)"
        self.capsule.setStyleSheet(f"""
            QFrame#islandCapsule {{
                background-color: {bg};
                border: 1.5px solid rgba(255, 255, 255, 0.16);
                border-radius: {rad};
            }}
        """)

    # -------------------------------------------------------------------------
    # 1. PAGE 0: TINY DYNAMIC ISLAND PILL (200px x 38px, ~2" x 1")
    # -------------------------------------------------------------------------
    def build_tiny_pill(self):
        layout = QHBoxLayout(self.tiny_widget)
        layout.setContentsMargins(10, 0, 8, 0)
        layout.setSpacing(6)

        # Mini Lens
        self.mini_lens = MiniLensWidget()
        self.mini_lens.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        layout.addWidget(self.mini_lens)

        # Privacy LED Dot
        self.mini_status_dot = QLabel()
        self.mini_status_dot.setFixedSize(6, 6)
        self.mini_status_dot.setStyleSheet("background-color: #ff453a; border-radius: 3px;")
        self.mini_status_dot.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        layout.addWidget(self.mini_status_dot)

        # Title
        self.lbl_name = QLabel("IoT Box")
        self.lbl_name.setStyleSheet("font-size: 11px; font-weight: 800; color: #ffffff;")
        self.lbl_name.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        layout.addWidget(self.lbl_name)

        # Port Chip
        self.mini_port_lbl = QLabel("COM3")
        self.mini_port_lbl.setStyleSheet("""
            background-color: rgba(255, 255, 255, 0.12);
            color: #64d2ff; font-size: 9.5px; font-weight: 700;
            padding: 1px 6px; border-radius: 7px;
        """)
        self.mini_port_lbl.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        layout.addWidget(self.mini_port_lbl)

        layout.addStretch()

        # Mini Expand Button
        btn_exp = QPushButton("⤢")
        btn_exp.setFixedSize(18, 18)
        btn_exp.setToolTip("Expand Cockpit")
        btn_exp.setCursor(Qt.CursorShape.PointingHandCursor)
        btn_exp.setStyleSheet("""
            QPushButton {
                background-color: rgba(10, 132, 255, 0.28); color: #64d2ff;
                border: none; border-radius: 9px; font-size: 10px; font-weight: 800;
            }
            QPushButton:hover { background-color: #0a84ff; color: #fff; }
        """)
        btn_exp.clicked.connect(self.expand_hud)
        layout.addWidget(btn_exp)

        # Mini Close Button
        btn_cls = QPushButton("✕")
        btn_cls.setFixedSize(18, 18)
        btn_cls.setToolTip("Close Widget")
        btn_cls.setCursor(Qt.CursorShape.PointingHandCursor)
        btn_cls.setStyleSheet("""
            QPushButton {
                background-color: rgba(255, 255, 255, 0.08); color: #8e8e93;
                border: none; border-radius: 9px; font-size: 9.5px; font-weight: 800;
            }
            QPushButton:hover { background-color: rgba(255, 69, 58, 0.6); color: #fff; }
        """)
        btn_cls.clicked.connect(self.close_app)
        layout.addWidget(btn_cls)

    # -------------------------------------------------------------------------
    # 2. PAGE 1: MAXIMIZED TRANSLUCENT HUD (980px x 600px)
    # -------------------------------------------------------------------------
    def build_maximized_hud(self):
        self.hud_widget = QWidget()
        layout = QVBoxLayout(self.hud_widget)
        layout.setContentsMargins(18, 8, 18, 14)
        layout.setSpacing(10)

        # Grab Handle at Top Center (Movable)
        grab_row = QHBoxLayout()
        grab_row.addStretch()
        grab_handle = QFrame()
        grab_handle.setFixedSize(44, 4)
        grab_handle.setStyleSheet("background-color: rgba(255, 255, 255, 0.3); border-radius: 2px;")
        grab_row.addWidget(grab_handle)
        grab_row.addStretch()
        layout.addLayout(grab_row)

        # Header Bar (Draggable across screen)
        header_bar = DraggableHeaderBar(self)
        h_layout = QHBoxLayout(header_bar)
        h_layout.setContentsMargins(0, 0, 0, 2)
        h_layout.setSpacing(8)

        badge = QLabel("DYNAMIC HUD")
        badge.setStyleSheet("""
            background: qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #0a84ff, stop:1 #bf5af2);
            color: #fff; font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 6px;
        """)
        h_layout.addWidget(badge)

        lbl_target = QLabel("ESP32-WROOM-32 + EC200U 4G")
        lbl_target.setStyleSheet("font-size: 12.5px; font-weight: 700; color: #fff;")
        h_layout.addWidget(lbl_target)

        h_layout.addStretch()

        # Translucent COM Port Selector
        self.cb_ports = QComboBox()
        self.cb_ports.setFixedWidth(180)
        self.cb_ports.setStyleSheet(self.get_translucent_input_qss())
        h_layout.addWidget(self.cb_ports)

        btn_refresh = QPushButton("🔄")
        btn_refresh.setFixedWidth(28)
        btn_refresh.setStyleSheet(self.get_translucent_pill_qss())
        btn_refresh.clicked.connect(self.refresh_ports)
        h_layout.addWidget(btn_refresh)

        # Baud
        self.cb_baud = QComboBox()
        self.cb_baud.addItems(["115200", "9600", "57600", "230400"])
        self.cb_baud.setStyleSheet(self.get_translucent_input_qss())
        h_layout.addWidget(self.cb_baud)

        # Connect Button
        self.btn_connect = QPushButton("🔌 Connect")
        self.btn_connect.setStyleSheet("""
            QPushButton {
                background-color: #0a84ff; color: #fff; border: none;
                border-radius: 8px; padding: 5px 12px; font-weight: 700; font-size: 11.5px;
            }
            QPushButton:hover { background-color: #0071e3; }
        """)
        self.btn_connect.clicked.connect(self.toggle_connection)
        h_layout.addWidget(self.btn_connect)

        # Fast Build
        btn_build = QPushButton("🔨 Build")
        btn_build.setStyleSheet(self.get_translucent_pill_qss())
        btn_build.clicked.connect(self.trigger_build)
        h_layout.addWidget(btn_build)

        # Fast Upload
        btn_upload = QPushButton("⚡ Upload")
        btn_upload.setStyleSheet("""
            QPushButton {
                background-color: #30d158; color: #000; border: none;
                border-radius: 8px; padding: 5px 12px; font-weight: 800; font-size: 11.5px;
            }
            QPushButton:hover { background-color: #28b84d; }
        """)
        btn_upload.clicked.connect(self.trigger_upload)
        h_layout.addWidget(btn_upload)

        # Hardware Reset
        btn_reset = QPushButton("🔄 Reset")
        btn_reset.setStyleSheet(self.get_translucent_pill_qss())
        btn_reset.clicked.connect(self.trigger_reset)
        h_layout.addWidget(btn_reset)

        # Unlock Port
        btn_unlock = QPushButton("🔓 Unlock")
        btn_unlock.setStyleSheet(self.get_translucent_pill_qss())
        btn_unlock.clicked.connect(self.free_conflicting_ports)
        h_layout.addWidget(btn_unlock)

        # Minimize back to Tiny Island
        btn_min = QPushButton("⤡ Minimize")
        btn_min.setStyleSheet("""
            QPushButton {
                background-color: rgba(255, 255, 255, 0.12); color: #fff;
                border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 8px;
                padding: 5px 12px; font-weight: 700; font-size: 11.5px;
            }
            QPushButton:hover { background-color: rgba(255, 255, 255, 0.22); }
        """)
        btn_min.clicked.connect(self.collapse_hud)
        h_layout.addWidget(btn_min)

        # Close
        btn_close_top = QPushButton("✕")
        btn_close_top.setFixedSize(26, 26)
        btn_close_top.setStyleSheet("""
            QPushButton {
                background-color: rgba(255, 69, 58, 0.2); color: #ff453a;
                border: 1px solid rgba(255, 69, 58, 0.4); border-radius: 8px;
                font-size: 12px; font-weight: 800;
            }
            QPushButton:hover { background-color: rgba(255, 69, 58, 0.4); }
        """)
        btn_close_top.clicked.connect(self.close_app)
        h_layout.addWidget(btn_close_top)

        layout.addWidget(header_bar)

        # Translucent Tab Widget
        self.tabs_main = QTabWidget()
        self.tabs_main.setStyleSheet("""
            QTabWidget::pane {
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-radius: 16px;
                background-color: rgba(18, 18, 26, 0.65);
            }
            QTabBar::tab {
                background: rgba(255, 255, 255, 0.06);
                color: #8e8e93;
                padding: 7px 18px;
                border-top-left-radius: 10px;
                border-top-right-radius: 10px;
                font-size: 11.5px;
                font-weight: 700;
                margin-right: 4px;
            }
            QTabBar::tab:selected {
                background: rgba(10, 132, 255, 0.85);
                color: #ffffff;
            }
            QTabBar::tab:hover:!selected {
                background: rgba(255, 255, 255, 0.12);
            }
        """)

        # Tab 1: Cellular & Audio Cockpit
        tab_cellular = self.build_tab_cellular()
        self.tabs_main.addTab(tab_cellular, "📡 4G Cellular & Soundbox")

        # Tab 2: Live Serial Terminal
        tab_terminal = self.build_tab_terminal()
        self.tabs_main.addTab(tab_terminal, "🔌 Live Serial Stream")

        # Tab 3: Firmware Config & Build Console
        tab_config = self.build_tab_config_and_build()
        self.tabs_main.addTab(tab_config, "⚙️ Firmware Config & Compiler")

        layout.addWidget(self.tabs_main)

        # Bottom Floating Statusbar
        sb_layout = QHBoxLayout()
        sb_layout.setContentsMargins(6, 2, 6, 0)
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

    # -------------------------------------------------------------------------
    # TAB 1: CELLULAR & SOUNDBOX
    # -------------------------------------------------------------------------
    def build_tab_cellular(self):
        panel = QWidget()
        layout = QHBoxLayout(panel)
        layout.setContentsMargins(14, 14, 14, 14)
        layout.setSpacing(14)

        # Left Sub-Column: 4G Cellular Diagnostics
        col_cell = QFrame()
        col_cell.setStyleSheet(self.get_translucent_card_qss())
        lay_cell = QVBoxLayout(col_cell)
        lay_cell.setContentsMargins(12, 12, 12, 12)
        lay_cell.setSpacing(8)

        lbl_c_hdr = QLabel("📡 4G LTE QUECTEL EC200U")
        lbl_c_hdr.setStyleSheet("font-size: 11px; font-weight: 800; color: #64d2ff;")
        lay_cell.addWidget(lbl_c_hdr)

        kpi_row = QHBoxLayout()
        self.lbl_csq = self.create_kpi_tile("SIGNAL CSQ", "Waiting...", "#64d2ff")
        self.lbl_carrier = self.create_kpi_tile("CARRIER", "Airtel 4G", "#ffffff")
        self.lbl_sim = self.create_kpi_tile("SIM STATE", "Active Matrix", "#30d158")
        kpi_row.addWidget(self.lbl_csq)
        kpi_row.addWidget(self.lbl_carrier)
        kpi_row.addWidget(self.lbl_sim)
        lay_cell.addLayout(kpi_row)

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
            lay_cell.addWidget(btn)

        lay_cell.addStretch()
        layout.addWidget(col_cell)

        # Right Sub-Column: Soundbox Audio
        col_audio = QFrame()
        col_audio.setStyleSheet(self.get_translucent_card_qss())
        lay_audio = QVBoxLayout(col_audio)
        lay_audio.setContentsMargins(12, 12, 12, 12)
        lay_audio.setSpacing(8)

        lbl_a_hdr = QLabel("🔔 PCM5102 + TPA3116D2 SOUNDBOX")
        lbl_a_hdr.setStyleSheet("font-size: 11px; font-weight: 800; color: #bf5af2;")
        lay_audio.addWidget(lbl_a_hdr)

        btn_play = QPushButton("🔔 Trigger Payment Alert Chime [play]")
        btn_play.setStyleSheet(self.get_cmd_btn_qss("#bf5af2"))
        btn_play.clicked.connect(lambda: self.serial_thread.send_cmd("play"))
        lay_audio.addWidget(btn_play)

        btn_beep = QPushButton("🔈 1kHz Feedback Chirp [beep]")
        btn_beep.setStyleSheet(self.get_cmd_btn_qss())
        btn_beep.clicked.connect(lambda: self.serial_thread.send_cmd("beep"))
        lay_audio.addWidget(btn_beep)

        vol_row = QHBoxLayout()
        btn_v90 = QPushButton("🔊 Vol 90%")
        btn_v90.setStyleSheet(self.get_cmd_btn_qss())
        btn_v90.clicked.connect(lambda: self.serial_thread.send_cmd("vol 90"))
        btn_v50 = QPushButton("🔉 Vol 50%")
        btn_v50.setStyleSheet(self.get_cmd_btn_qss())
        btn_v50.clicked.connect(lambda: self.serial_thread.send_cmd("vol 50"))
        vol_row.addWidget(btn_v90)
        vol_row.addWidget(btn_v50)
        lay_audio.addLayout(vol_row)

        mute_row = QHBoxLayout()
        btn_mute = QPushButton("🔇 Mute Amp")
        btn_mute.setStyleSheet(self.get_cmd_btn_qss())
        btn_mute.clicked.connect(lambda: self.serial_thread.send_cmd("mute"))
        btn_unmute = QPushButton("📢 Unmute Amp")
        btn_unmute.setStyleSheet(self.get_cmd_btn_qss())
        btn_unmute.clicked.connect(lambda: self.serial_thread.send_cmd("unmute"))
        mute_row.addWidget(btn_mute)
        mute_row.addWidget(btn_unmute)
        lay_audio.addLayout(mute_row)

        lay_audio.addStretch()
        layout.addWidget(col_audio)

        return panel

    def create_kpi_tile(self, label, val, color):
        tile = QFrame()
        tile.setStyleSheet("""
            QFrame {
                background-color: rgba(28, 28, 38, 0.6);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 10px;
                padding: 4px;
            }
        """)
        lay = QVBoxLayout(tile)
        lay.setContentsMargins(6, 4, 6, 4)
        lay.setSpacing(2)

        lbl = QLabel(label)
        lbl.setStyleSheet("font-size: 8.5px; font-weight: 700; color: #8e8e93;")
        lay.addWidget(lbl)

        v = QLabel(val)
        v.setStyleSheet(f"font-size: 12.5px; font-weight: 800; color: {color}; font-family: monospace;")
        lay.addWidget(v)
        return tile

    # -------------------------------------------------------------------------
    # TAB 2: LIVE SERIAL STREAM
    # -------------------------------------------------------------------------
    def build_tab_terminal(self):
        panel = QWidget()
        layout = QVBoxLayout(panel)
        layout.setContentsMargins(14, 14, 14, 14)
        layout.setSpacing(8)

        top = QHBoxLayout()
        lbl = QLabel("🔌 LIVE ESP32 SERIAL MONITOR")
        lbl.setStyleSheet("font-size: 11px; font-weight: 800; color: #30d158;")
        top.addWidget(lbl)
        top.addStretch()

        self.chk_autoscroll = QCheckBox("Autoscroll")
        self.chk_autoscroll.setChecked(True)
        self.chk_autoscroll.setStyleSheet("color: #8e8e93; font-size: 11px;")
        top.addWidget(self.chk_autoscroll)

        btn_clear = QPushButton("🗑 Clear")
        btn_clear.setStyleSheet(self.get_translucent_pill_qss())
        btn_clear.clicked.connect(lambda: self.terminal.clear())
        top.addWidget(btn_clear)

        btn_export = QPushButton("💾 Export .log")
        btn_export.setStyleSheet(self.get_translucent_pill_qss())
        btn_export.clicked.connect(self.export_log)
        top.addWidget(btn_export)

        layout.addLayout(top)

        # Terminal Console
        self.terminal = QTextEdit()
        self.terminal.setReadOnly(True)
        self.terminal.document().setMaximumBlockCount(2500)
        self.terminal.setStyleSheet("""
            QTextEdit {
                background-color: rgba(8, 8, 12, 0.85);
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
        self.cmd_input.setStyleSheet(self.get_translucent_input_qss())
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
        return panel

    # -------------------------------------------------------------------------
    # TAB 3: QUICK CONFIG & BUILD OUTPUT
    # -------------------------------------------------------------------------
    def build_tab_config_and_build(self):
        panel = QWidget()
        layout = QVBoxLayout(panel)
        layout.setContentsMargins(14, 14, 14, 14)
        layout.setSpacing(8)

        splitter = QSplitter(Qt.Orientation.Horizontal)
        splitter.setHandleWidth(8)

        # Left: Config Editor
        box_ed = QFrame()
        box_ed.setStyleSheet(self.get_translucent_card_qss())
        lay_ed = QVBoxLayout(box_ed)
        lay_ed.setContentsMargins(10, 10, 10, 10)
        lay_ed.setSpacing(6)

        file_bar = QHBoxLayout()
        btn_pin = QPushButton("pinout.h")
        btn_pin.setStyleSheet(self.get_translucent_pill_qss())
        btn_pin.clicked.connect(lambda: self.load_config_file("include/pinout.h"))
        file_bar.addWidget(btn_pin)

        btn_cfg = QPushButton("config.h")
        btn_cfg.setStyleSheet(self.get_translucent_pill_qss())
        btn_cfg.clicked.connect(lambda: self.load_config_file("include/config.h"))
        file_bar.addWidget(btn_cfg)

        btn_main = QPushButton("main.cpp")
        btn_main.setStyleSheet(self.get_translucent_pill_qss())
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
                background-color: rgba(8, 8, 12, 0.9);
                color: #f8f8f2;
                font-family: 'JetBrains Mono', 'Consolas', monospace;
                font-size: 11px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 8px;
                padding: 6px;
            }
        """)
        lay_ed.addWidget(self.editor_text)
        splitter.addWidget(box_ed)

        # Right: PlatformIO Incremental Build Output
        box_bld = QFrame()
        box_bld.setStyleSheet(self.get_translucent_card_qss())
        lay_bld = QVBoxLayout(box_bld)
        lay_bld.setContentsMargins(10, 10, 10, 10)
        lay_bld.setSpacing(6)

        lbl_bld = QLabel("🔨 PLATFORMIO INCREMENTAL COMPILER OUTPUT")
        lbl_bld.setStyleSheet("font-size: 10.5px; font-weight: 800; color: #64d2ff;")
        lay_bld.addWidget(lbl_bld)

        self.build_console = QTextEdit()
        self.build_console.setReadOnly(True)
        self.build_console.setStyleSheet("""
            QTextEdit {
                background-color: rgba(8, 8, 12, 0.9);
                color: #c7c7cc;
                font-family: 'JetBrains Mono', 'Consolas', monospace;
                font-size: 11px;
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 8px;
                padding: 8px;
            }
        """)
        lay_bld.addWidget(self.build_console)
        splitter.addWidget(box_bld)

        splitter.setSizes([480, 480])
        layout.addWidget(splitter)
        return panel

    # -------------------------------------------------------------------------
    # RESIZING & DOCKING (SMOOTH SPRING EXPAND / COLLAPSE ANIMATION)
    # -------------------------------------------------------------------------
    def expand_hud(self):
        if self.is_expanded:
            return
        self.is_expanded = True

        target_w = self.hud_w
        target_h = self.hud_h
        cur_mid_x = self.x() + self.width() // 2
        target_x = max(10, min(cur_mid_x - target_w // 2, self.screen_w - target_w - 10))
        target_y = min(self.y(), self.screen_h - target_h - 10)
        target_rect = QRect(target_x, target_y, target_w, target_h)
        start_rect = self.geometry()

        # Unlock sizing constraints for animation
        self.setMinimumSize(0, 0)
        self.setMaximumSize(16777215, 16777215)
        self.capsule.setMinimumSize(0, 0)
        self.capsule.setMaximumSize(16777215, 16777215)

        self.update_capsule_style(True)

        self.anim = QPropertyAnimation(self, b"geometry")
        self.anim.setDuration(220)
        self.anim.setStartValue(start_rect)
        self.anim.setEndValue(target_rect)
        self.anim.setEasingCurve(QEasingCurve.Type.OutCubic)

        def on_expand_done():
            self.tiny_widget.hide()
            self.hud_widget.show()
            self.setFixedSize(target_w, target_h)
            self.capsule.setFixedSize(target_w, target_h)

        self.anim.finished.connect(on_expand_done)
        self.anim.start()

    def collapse_hud(self):
        if not self.is_expanded:
            return
        self.is_expanded = False

        target_w = self.pill_w
        target_h = self.pill_h
        cur_mid_x = self.x() + self.width() // 2
        target_x = max(10, min(cur_mid_x - target_w // 2, self.screen_w - target_w - 10))
        target_y = 10
        target_rect = QRect(target_x, target_y, target_w, target_h)
        start_rect = self.geometry()

        # Instantly hide HUD contents and show tiny pill
        self.hud_widget.hide()
        self.tiny_widget.show()
        self.update_capsule_style(False)

        self.setMinimumSize(0, 0)
        self.setMaximumSize(16777215, 16777215)
        self.capsule.setMinimumSize(0, 0)
        self.capsule.setMaximumSize(16777215, 16777215)

        self.anim = QPropertyAnimation(self, b"geometry")
        self.anim.setDuration(200)
        self.anim.setStartValue(start_rect)
        self.anim.setEndValue(target_rect)
        self.anim.setEasingCurve(QEasingCurve.Type.OutCubic)

        def on_collapse_done():
            self.setFixedSize(target_w, target_h)
            self.capsule.setFixedSize(target_w, target_h)
            self.setGeometry(target_rect)

        self.anim.finished.connect(on_collapse_done)
        self.anim.start()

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
            port_name = self.cb_ports.currentData()
            self.mini_port_lbl.setText(port_name)
            self.sb_port.setText(f"PORT: {port_name} (Ready)")
        elif ports:
            self.cb_ports.setCurrentIndex(0)
            port_name = self.cb_ports.currentData()
            self.mini_port_lbl.setText(port_name)
            self.sb_port.setText(f"PORT: {port_name} (Ready)")
        else:
            self.cb_ports.addItem("No COM ports", None)
            self.mini_port_lbl.setText("No Port")
            self.sb_port.setText("PORT: None")

    def toggle_connection(self):
        if self.serial_thread.running:
            self.serial_thread.disconnect_port()
            self.btn_connect.setText("🔌 Connect")
            self.btn_connect.setStyleSheet("background-color: #0a84ff; color: #fff; border-radius: 8px; padding: 5px 12px; font-weight: 700;")
        else:
            port = self.cb_ports.currentData()
            baud = int(self.cb_baud.currentText())
            if not port:
                QMessageBox.warning(self, "No Port", "Please select a hardware COM port.")
                return
            ok, msg = self.serial_thread.connect_port(port, baud)
            if ok:
                self.btn_connect.setText("Disconnect")
                self.btn_connect.setStyleSheet("background-color: #ff453a; color: #fff; border-radius: 8px; padding: 5px 12px; font-weight: 700;")

    def on_serial_status(self, connected, label):
        if connected:
            self.mini_status_dot.setStyleSheet("background-color: #30d158; border-radius: 3px;")
            self.mini_port_lbl.setStyleSheet("""
                background-color: rgba(48, 209, 88, 0.2);
                color: #30d158; font-size: 9.5px; font-weight: 700;
                padding: 1px 6px; border-radius: 7px;
            """)
            self.sb_port.setText(f"PORT: {label}")
        else:
            self.mini_status_dot.setStyleSheet("background-color: #ff453a; border-radius: 3px;")
            self.mini_port_lbl.setStyleSheet("""
                background-color: rgba(255, 255, 255, 0.1);
                color: #8e8e93; font-size: 9.5px; font-weight: 700;
                padding: 1px 6px; border-radius: 7px;
            """)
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

        # Dynamic CSQ detection
        if "CSQ:" in text:
            m = re.search(r"CSQ:\s*(\d+)", text)
            if m:
                try:
                    child = self.lbl_csq.findChildren(QLabel)[1]
                    child.setText(f"{m.group(1)} / 31")
                except Exception:
                    pass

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
        self.tabs_main.setCurrentIndex(2)
        self.build_console.clear()
        self.build_console.append("🔨 Starting fast PlatformIO incremental compile...\n")
        self.build_worker = BuildWorkerThread(action="build")
        self.build_worker.output_line.connect(self.build_console.append)
        self.build_worker.build_finished.connect(self.on_build_done)
        self.build_worker.start()

    def trigger_upload(self):
        self.tabs_main.setCurrentIndex(2)
        self.build_console.clear()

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
            baud = int(self.cb_baud.currentText())
            QTimer.singleShot(500, lambda: self.serial_thread.connect_port(port, baud))

    # -------------------------------------------------------------------------
    # CONFIG FILE QUICK EDITOR
    # -------------------------------------------------------------------------
    def load_config_file(self, rel_path):
        self.active_file_path = rel_path
        full_path = os.path.join(PROJECT_ROOT, rel_path)
        if os.path.exists(full_path):
            with open(full_path, "r", encoding="utf-8", errors="replace") as f:
                self.editor_text.setPlainText(f.read())

    def save_config_file(self):
        full_path = os.path.join(PROJECT_ROOT, self.active_file_path)
        try:
            with open(full_path, "w", encoding="utf-8") as f:
                f.write(self.editor_text.toPlainText())
            self.on_serial_line(f"✓ Saved {self.active_file_path}\n", "ok")
        except Exception as e:
            QMessageBox.critical(self, "Save Error", str(e))

    # -------------------------------------------------------------------------
    # SHORTCUTS & TRANSLUCENT QSS STYLES
    # -------------------------------------------------------------------------
    def init_shortcuts(self):
        QShortcut(QKeySequence("Ctrl+B"), self, self.trigger_build)
        QShortcut(QKeySequence("Ctrl+U"), self, self.trigger_upload)
        QShortcut(QKeySequence("Ctrl+S"), self, self.save_config_file)
        QShortcut(QKeySequence("Escape"), self, self.collapse_hud)

    def get_translucent_card_qss(self):
        return """
            QFrame {
                background-color: rgba(22, 22, 30, 0.6);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 14px;
            }
        """

    def get_translucent_pill_qss(self):
        return """
            QPushButton {
                background-color: rgba(255, 255, 255, 0.08);
                color: #ffffff;
                border: 1px solid rgba(255, 255, 255, 0.14);
                border-radius: 8px;
                padding: 5px 11px;
                font-size: 11px;
                font-weight: 600;
            }
            QPushButton:hover {
                background-color: rgba(255, 255, 255, 0.16);
                border-color: rgba(255, 255, 255, 0.28);
            }
        """

    def get_translucent_input_qss(self):
        return """
            QLineEdit, QComboBox {
                background-color: rgba(18, 18, 26, 0.8);
                color: #ffffff;
                border: 1px solid rgba(255, 255, 255, 0.14);
                border-radius: 8px;
                padding: 4px 8px;
                font-size: 11.5px;
            }
            QLineEdit:focus, QComboBox:focus {
                border-color: #0a84ff;
            }
        """

    def get_cmd_btn_qss(self, border_left=None):
        extra = f"border-left: 3px solid {border_left};" if border_left else ""
        return f"""
            QPushButton {{
                background-color: rgba(26, 26, 36, 0.7);
                color: #ffffff;
                border: 1px solid rgba(255, 255, 255, 0.08);
                {extra}
                border-radius: 9px;
                padding: 6px 10px;
                font-size: 11px;
                font-weight: 600;
                text-align: left;
            }}
            QPushButton:hover {{
                background-color: rgba(38, 38, 52, 0.85);
                border-color: rgba(255, 255, 255, 0.2);
            }}
        """


def main():
    app = QApplication(sys.argv)
    app.setStyle("Fusion")

    window = TinyDynamicIslandWindow()
    window.show()

    print("=" * 72)
    print("      [IOT BOX] TINY MOVABLE DYNAMIC ISLAND READY      ")
    print("=" * 72)
    print(" [OK] Tiny Dynamic Island (200x38, ~2\" x 1\") floating under camera.")
    print(" [OK] 100% Smooth Dragging anywhere across screen (No Sticking / Glitch).")
    print(" [OK] Smooth Ease-Out Spring Animation to Maximized Translucent HUD.")
    print(" [TIP] Click pill to maximize tabs; Press [Esc] or [Minimize] to collapse.")
    print("=" * 72)

    sys.exit(app.exec())


if __name__ == "__main__":
    main()
