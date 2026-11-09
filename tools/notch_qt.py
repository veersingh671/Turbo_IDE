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
    QLineEdit, QTabWidget, QSizePolicy, QMenu, QGraphicsDropShadowEffect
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

    def __init__(self, action="build", port=None, board_env=None):
        super().__init__()
        self.action = action
        self.port = port
        self.board_env = board_env

    def run(self):
        pio_bin = os.path.join(os.path.expanduser("~"), ".platformio", "penv", "Scripts", "pio.exe")
        if not os.path.exists(pio_bin):
            pio_bin = "pio"

        cmd = [pio_bin, "run"]
        if self.board_env:
            cmd.extend(["-e", self.board_env])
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
# BACKGROUND HARDWARE PORT AUTO-SEARCH / DETECTOR THREAD
# -----------------------------------------------------------------------------
class PortScannerThread(QThread):
    # Emits: (ports_list, best_port_device, is_changed, is_new_device, device_desc)
    ports_changed = pyqtSignal(list, str, bool, bool, str)
    search_tick = pyqtSignal(int)

    def __init__(self, interval_ms=1000):
        super().__init__()
        self.interval_ms = interval_ms
        self.running = True
        self.enabled = True
        self._last_devices = set()
        self._tick = 0
        self._force_requested = False

    def set_enabled(self, enabled):
        self.enabled = enabled
        if enabled:
            self._force_requested = True

    def force_scan(self):
        self._force_requested = True

    def stop(self):
        self.running = False
        self.wait(350)

    @staticmethod
    def score_port(p):
        """
        Rank serial ports to prioritize real ESP32 devkits / USB UART bridges
        over virtual or Bluetooth COM ports.
        """
        desc = (p.description or "").upper()
        hwid = (p.hwid or "").upper()

        # Penalize Bluetooth and virtual ports
        if "BTHENUM" in hwid or "BLUETOOTH" in desc or "BTH" in hwid:
            return -50

        # Native Espressif USB / JTAG (ESP32-S2/S3/C3)
        if "303A" in hwid or "ESPRESSIF" in desc or "ESP32" in desc:
            return 100
        # WCH CH340 / CH341 (standard ESP32 DevKit / NodeMCU)
        if "1A86" in hwid or "CH340" in desc or "CH341" in desc or "CH9102" in desc:
            return 90
        # Silicon Labs CP210x (ESP32 DevKit-C, etc.)
        if "10C4" in hwid or "CP210" in desc or "SILICON LABS" in desc:
            return 85
        # FTDI FT232R / FT2232
        if "0403" in hwid or "FTDI" in desc:
            return 80
        # Prolific / other UART bridges
        if "067B" in hwid or "PL2303" in desc:
            return 70
        # Generic USB Serial / ACM
        if "USB" in desc or "UART" in desc or "SERIAL" in desc:
            return 60
        return 20

    def _select_best_port(self, ports):
        if not ports:
            return "", ""
        ranked = sorted(ports, key=self.score_port, reverse=True)
        if ranked and self.score_port(ranked[0]) > 0:
            best = ranked[0]
            clean_desc = best.description.split('(')[0].strip() if best.description else "USB Serial"
            return best.device, clean_desc
        first = ports[0]
        return first.device, (first.description.split('(')[0].strip() if first.description else "Serial Port")

    def run(self):
        first_run = True
        while self.running:
            if self.enabled or self._force_requested:
                try:
                    ports = list(list_ports.comports())
                    curr_devices = {p.device for p in ports}

                    if first_run or self._force_requested or curr_devices != self._last_devices:
                        is_new = bool(curr_devices - self._last_devices) if not first_run and not self._force_requested else bool(curr_devices)
                        self._last_devices = curr_devices
                        self._force_requested = False
                        best_device, best_desc = self._select_best_port(ports)
                        self.ports_changed.emit(ports, best_device, True, is_new, best_desc)
                        first_run = False

                    self._tick += 1
                    self.search_tick.emit(self._tick)
                except Exception:
                    pass
            self.msleep(self.interval_ms)


# -----------------------------------------------------------------------------
# AUDIO FEEDBACK & SOUNDBOX CHIME ENGINE
# -----------------------------------------------------------------------------
def play_sound_async(kind):
    def _worker():
        import winsound
        try:
            if kind == "pop":
                winsound.Beep(920, 35)
            elif kind == "expand":
                winsound.Beep(620, 35)
                winsound.Beep(980, 50)
            elif kind == "collapse":
                winsound.Beep(980, 35)
                winsound.Beep(620, 45)
            elif kind == "paytm_success":
                # Paytm / PhonePe Soundbox 4-note ascending payment melody
                winsound.Beep(784, 90)   # G5
                winsound.Beep(1046, 90)  # C6
                winsound.Beep(1318, 90)  # E6
                winsound.Beep(1568, 180) # G6
            elif kind == "upi_dingdong":
                # 2-tone melodic payment alert ding-dong
                winsound.Beep(1046, 120) # C6
                winsound.Beep(1318, 220) # E6
            elif kind == "battery_low":
                # Warning descending beep
                winsound.Beep(880, 100)
                winsound.Beep(440, 200)
            elif kind == "beep1k":
                winsound.Beep(1000, 300)
            elif kind == "fanfare":
                winsound.Beep(523, 70)
                winsound.Beep(659, 70)
                winsound.Beep(784, 140)
        except Exception:
            pass
    threading.Thread(target=_worker, daemon=True).start()


def format_bytes(num):
    for unit in ['B', 'KB', 'MB', 'GB']:
        if abs(num) < 1024.0:
            return f"{num:3.1f} {unit}"
        num /= 1024.0
    return f"{num:.1f} TB"


# -----------------------------------------------------------------------------
# CUTE ALIVE COMPANION LENS (Animated Breathing & Blinking Eye)
# -----------------------------------------------------------------------------
class CuteAliveLensWidget(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setFixedSize(16, 16)
        self.is_blinking = False
        self.glow_phase = 0.0
        self.mood = "NORMAL"  # "NORMAL", "HAPPY", "BUSY"

        # 50ms breathing pulse timer
        self.anim_timer = QTimer(self)
        self.anim_timer.timeout.connect(self._step_anim)
        self.anim_timer.start(50)

        # Natural blink timer (every 3.8s)
        self.blink_timer = QTimer(self)
        self.blink_timer.timeout.connect(self._do_blink)
        self.blink_timer.start(3800)

    def _step_anim(self):
        self.glow_phase += 0.12
        self.update()

    def _do_blink(self):
        self.is_blinking = True
        self.update()
        QTimer.singleShot(130, self._end_blink)

    def _end_blink(self):
        self.is_blinking = False
        self.update()

    def set_mood(self, mood):
        self.mood = mood
        self.update()

    def paintEvent(self, event):
        import math
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)

        # 1. Subtle living breathing halo
        alpha = int(120 + 70 * math.sin(self.glow_phase))
        if self.mood == "HAPPY":
            halo_color = QColor(48, 209, 88, alpha)
        elif self.mood == "BUSY":
            halo_color = QColor(191, 90, 242, alpha)
        else:
            halo_color = QColor(10, 132, 255, alpha)

        painter.setBrush(QBrush(halo_color))
        painter.setPen(Qt.PenStyle.NoPen)
        painter.drawEllipse(0, 0, 16, 16)

        # 2. Dark glass eye base
        painter.setBrush(QBrush(QColor(8, 10, 16)))
        painter.setPen(QPen(QColor(35, 40, 55), 1))
        painter.drawEllipse(2, 2, 12, 12)

        # 3. Cute Eye / Pupil Expression
        if self.is_blinking:
            # Cute sleepy closed eyelid curve
            painter.setPen(QPen(QColor(220, 240, 255), 1.5))
            painter.drawLine(4, 8, 12, 8)
        else:
            # Iris
            if self.mood == "HAPPY":
                iris_color = QColor(48, 209, 88)
            elif self.mood == "BUSY":
                iris_color = QColor(191, 90, 242)
            else:
                iris_color = QColor(100, 210, 255)

            painter.setBrush(QBrush(iris_color))
            painter.setPen(Qt.PenStyle.NoPen)
            painter.drawEllipse(4, 4, 8, 8)

            # Deep center pupil
            painter.setBrush(QBrush(QColor(5, 7, 12)))
            painter.drawEllipse(5, 5, 5, 5)

            # Cute sparkle reflection dot
            painter.setBrush(QBrush(QColor(255, 255, 255, 240)))
            painter.drawEllipse(5, 5, 2, 2)
            painter.drawEllipse(8, 7, 1, 1)


# -----------------------------------------------------------------------------
# CUTE MINI EQUALIZER / TELEMETRY DANCE BARS (Dynamic Island Live Activity)
# -----------------------------------------------------------------------------
class MiniEqualizerWidget(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setFixedSize(13, 14)
        self.phase = 0.0
        self.is_active = False

        self.timer = QTimer(self)
        self.timer.timeout.connect(self._step)
        self.timer.start(75)

    def trigger_activity(self):
        self.is_active = True
        QTimer.singleShot(1400, lambda: setattr(self, 'is_active', False))

    def _step(self):
        self.phase += 0.35 if self.is_active else 0.12
        self.update()

    def paintEvent(self, event):
        import math
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)
        painter.setPen(Qt.PenStyle.NoPen)

        # 3 dancing bars
        amp = 7 if self.is_active else 3
        h1 = 3 + int(amp * (math.sin(self.phase) + 1) / 2)
        h2 = 3 + int((amp + 2) * (math.sin(self.phase + 1.2) + 1) / 2)
        h3 = 3 + int(amp * (math.sin(self.phase + 2.4) + 1) / 2)

        bar_color = QColor(48, 209, 88) if self.is_active else QColor(100, 210, 255, 160)
        painter.setBrush(QBrush(bar_color))
        painter.drawRoundedRect(1, 14 - h1, 2, h1, 1, 1)
        painter.drawRoundedRect(5, 14 - h2, 2, h2, 1, 1)
        painter.drawRoundedRect(9, 14 - h3, 2, h3, 1, 1)


# -----------------------------------------------------------------------------
# 5-BAR CELLULAR SIGNAL RF WIDGET
# -----------------------------------------------------------------------------
class SignalRFBarsWidget(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setFixedSize(30, 18)
        self.csq = 18

    def set_csq(self, csq):
        self.csq = csq
        self.update()

    def paintEvent(self, event):
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)
        painter.setPen(Qt.PenStyle.NoPen)

        bars_lit = 0
        if self.csq >= 26:
            bars_lit = 5
        elif self.csq >= 20:
            bars_lit = 4
        elif self.csq >= 15:
            bars_lit = 3
        elif self.csq >= 10:
            bars_lit = 2
        elif self.csq > 0:
            bars_lit = 1

        for i in range(5):
            h = 4 + i * 3
            y = 18 - h
            x = i * 6
            color = QColor(48, 209, 88) if (i < bars_lit) else QColor(255, 255, 255, 35)
            painter.setBrush(QBrush(color))
            painter.drawRoundedRect(x, y, 4, h, 1.5, 1.5)


# -----------------------------------------------------------------------------
# DRAGGABLE HEADER BAR WIDGET (For Maximized Mode)
# -----------------------------------------------------------------------------
class DraggableHeaderBar(QWidget):
    def __init__(self, main_win):
        super().__init__()
        self.main_win = main_win
        self.setCursor(Qt.CursorShape.SizeAllCursor)

    def mousePressEvent(self, event):
        if event.button() == Qt.MouseButton.LeftButton:
            child = self.childAt(event.position().toPoint())
            if child is None or child == self:
                self.main_win.start_drag(event)
            else:
                event.ignore()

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
        if event.button() == Qt.MouseButton.RightButton:
            self.main_win.show_transparency_menu(event.globalPosition().toPoint())
            event.accept()
            return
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
        self.notch_alpha = 0.18  # Sleek crystal-clear transparent glass default
        self.active_file_path = "include/pinout.h"
        self.history = []
        self.history_idx = -1

        # Smooth drag & telemetry variables
        self._is_dragging = False
        self._drag_start_global = None
        self._drag_start_win = None
        self.anim = None
        self.anim_snap = None
        self.bytes_rx = 0
        self.bytes_tx = 0

        # Hardware COM Port Auto-Detection & Monitoring
        self.auto_search_enabled = True
        self.auto_connect_enabled = False
        self.cached_ports = []
        self.detected_port = None
        self.detected_desc = ""

        # Background Serial Worker
        self.serial_thread = SerialReaderThread()
        self.serial_thread.line_received.connect(self.on_serial_line)
        self.serial_thread.status_changed.connect(self.on_serial_status)

        # Background Port Auto-Scanner Thread (continuous real-time detection)
        self.port_scanner = PortScannerThread(interval_ms=1000)
        self.port_scanner.ports_changed.connect(self.on_ports_changed)
        self.port_scanner.search_tick.connect(self.on_search_tick)

        # Window Flags: Frameless, Always on Top, Tool Window
        self.setWindowFlags(
            Qt.WindowType.FramelessWindowHint |
            Qt.WindowType.WindowStaysOnTopHint |
            Qt.WindowType.Tool
        )
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground, True)
        QApplication.setQuitOnLastWindowClosed(False)

        # Dimensions:
        # TINY Pill: 250px wide, 38px high (~2.5" x 1" camera notch with cute alive eye, equalizer & auto port search)
        self.pill_w = 250
        self.pill_h = 38
        # Maximized Glass HUD: 1060px wide, 640px high (Spacious, beautifully structured!)
        self.hud_w = 1060
        self.hud_h = 640

        self.init_ui()
        self.init_shortcuts()
        self.port_scanner.start()
        self.load_config_file("include/pinout.h")

        # Automatically center directly under the laptop camera on primary screen!
        self.snap_to_camera(animate=False)

    # -------------------------------------------------------------------------
    # DUAL-MONITOR MULTI-SCREEN SYSTEM
    # -------------------------------------------------------------------------
    def get_current_screen(self):
        center = self.geometry().center()
        screen = QApplication.screenAt(center)
        if not screen:
            screen = QApplication.screenAt(self.pos())
        if not screen:
            screen = QApplication.primaryScreen()
        return screen

    def snap_to_camera(self, animate=True):
        """Automatically centers the Dynamic Island directly under the laptop camera on the primary display."""
        primary = QApplication.primaryScreen()
        p_geo = primary.geometry()

        target_w = self.hud_w if self.is_expanded else self.pill_w
        target_h = self.hud_h if self.is_expanded else self.pill_h
        target_x = p_geo.x() + (p_geo.width() - target_w) // 2
        target_y = p_geo.y() + 8
        target_rect = QRect(target_x, target_y, target_w, target_h)

        if animate:
            play_sound_async("pop")
            self.anim_snap = QPropertyAnimation(self, b"geometry")
            self.anim_snap.setDuration(220)
            self.anim_snap.setStartValue(self.geometry())
            self.anim_snap.setEndValue(target_rect)
            self.anim_snap.setEasingCurve(QEasingCurve.Type.OutCubic)
            self.anim_snap.start()
        else:
            self.setGeometry(target_rect)

    def switch_screen(self):
        """Smoothly flips the notch between the primary laptop screen and external monitor (LG UltraGear)."""
        screens = QApplication.screens()
        if len(screens) < 2:
            self.snap_to_camera(True)
            return

        cur_screen = self.get_current_screen()
        # Toggle between laptop and secondary monitor
        other_screen = screens[1] if cur_screen == screens[0] else screens[0]
        o_geo = other_screen.geometry()

        target_w = self.hud_w if self.is_expanded else self.pill_w
        target_h = self.hud_h if self.is_expanded else self.pill_h
        target_h = self.height()
        target_x = o_geo.x() + (o_geo.width() - target_w) // 2
        target_y = o_geo.y() + 8
        target_rect = QRect(target_x, target_y, target_w, target_h)

        play_sound_async("pop")
        self.anim_snap = QPropertyAnimation(self, b"geometry")
        self.anim_snap.setDuration(240)
        self.anim_snap.setStartValue(self.geometry())
        self.anim_snap.setEndValue(target_rect)
        self.anim_snap.setEasingCurve(QEasingCurve.Type.OutCubic)
        self.anim_snap.start()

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
        if event.button() == Qt.MouseButton.LeftButton:
            if self.is_expanded:
                child = self.childAt(event.position().toPoint())
                if child is not None and child != self and child != self.capsule:
                    event.ignore()
                    return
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

        # Strictly lock window and capsule to 215x38
        self.setFixedSize(self.pill_w, self.pill_h)
        self.capsule.setFixedSize(self.pill_w, self.pill_h)

    def set_notch_alpha(self, alpha):
        self.notch_alpha = alpha
        self.update_capsule_style(self.is_expanded)

    def show_transparency_menu(self, global_pos):
        menu = QMenu(self)
        menu.setStyleSheet("""
            QMenu {
                background-color: rgba(22, 22, 32, 0.95);
                color: #ffffff;
                border: 1px solid rgba(255, 255, 255, 0.20);
                border-radius: 12px;
                padding: 6px;
            }
            QMenu::item {
                padding: 6px 18px;
                border-radius: 6px;
                font-size: 11px;
                font-weight: 600;
            }
            QMenu::item:selected {
                background-color: #0a84ff;
                color: #ffffff;
            }
            QMenu::separator {
                height: 1px;
                background-color: rgba(255, 255, 255, 0.12);
                margin: 4px 8px;
            }
        """)

        cur = getattr(self, "notch_alpha", 0.18)
        c1 = "  ✓" if abs(cur - 0.08) < 0.03 else ""
        c2 = "  ✓" if abs(cur - 0.18) < 0.03 else ""
        c3 = "  ✓" if abs(cur - 0.35) < 0.03 else ""
        c4 = "  ✓" if abs(cur - 0.75) < 0.03 else ""

        a1 = menu.addAction(f"💎 Ultra Clear Glass (8%){c1}")
        a2 = menu.addAction(f"🔮 Crystal Tint (18% - Default){c2}")
        a3 = menu.addAction(f"🌫️ Frosted Glass (35%){c3}")
        a4 = menu.addAction(f"⬛ Solid Dark (75%){c4}")
        menu.addSeparator()
        a_snap = menu.addAction("🎯 Snap Under Camera (Ctrl+0)")
        a_switch = menu.addAction("🖥️ Switch Monitor (Ctrl+M)")
        menu.addSeparator()
        a_rescan = menu.addAction("🔍 Search Ports Now (F5)")
        auto_lbl = "⚡ Auto Port Search: ACTIVE ✓" if self.auto_search_enabled else "⚡ Auto Port Search: Paused"
        a_auto = menu.addAction(auto_lbl)
        autoconn_lbl = "🔌 Auto-Connect on Detection: ON ✓" if self.auto_connect_enabled else "🔌 Auto-Connect on Detection: OFF"
        a_autoconn = menu.addAction(autoconn_lbl)
        menu.addSeparator()
        if not self.is_expanded:
            a_exp = menu.addAction("⤢ Expand Studio")
        else:
            a_exp = menu.addAction("⤡ Minimize to Notch (Esc)")

        action = menu.exec(global_pos)
        if action == a1:
            self.set_notch_alpha(0.08)
        elif action == a2:
            self.set_notch_alpha(0.18)
        elif action == a3:
            self.set_notch_alpha(0.35)
        elif action == a4:
            self.set_notch_alpha(0.75)
        elif action == a_snap:
            self.snap_to_camera(True)
        elif action == a_switch:
            self.switch_screen()
        elif action == a_rescan:
            self.force_port_rescan()
        elif action == a_auto:
            self.toggle_auto_search()
        elif action == a_autoconn:
            self.toggle_auto_connect()
        elif action == a_exp:
            if not self.is_expanded:
                self.expand_hud()
            else:
                self.collapse_hud()

    def update_capsule_style(self, expanded):
        if expanded:
            # Translucent Frosted Glass HUD (Expanded Studio)
            self.capsule.setStyleSheet("""
                QFrame#islandCapsule {
                    background: qlineargradient(x1:0, y1:0, x2:0, y2:1,
                        stop:0 rgba(255, 255, 255, 0.10),
                        stop:0.04 rgba(14, 16, 26, 0.72),
                        stop:1 rgba(8, 10, 18, 0.68));
                    border: 1.2px solid rgba(255, 255, 255, 0.16);
                    border-top: 1.5px solid rgba(255, 255, 255, 0.35);
                    border-radius: 22px;
                }
            """)
        else:
            # 100% Transparent Dynamic Island Camera Notch Glass
            alpha = getattr(self, "notch_alpha", 0.18)
            hover_alpha = min(0.55, alpha + 0.16)
            self.capsule.setStyleSheet(f"""
                QFrame#islandCapsule {{
                    background: qlineargradient(x1:0, y1:0, x2:0, y2:1,
                        stop:0 rgba(255, 255, 255, 0.15),
                        stop:0.10 rgba(14, 16, 26, {alpha:.2f}),
                        stop:1 rgba(6, 8, 16, {alpha * 0.85:.2f}));
                    border: 1px solid rgba(255, 255, 255, 0.22);
                    border-top: 1.5px solid rgba(255, 255, 255, 0.45);
                    border-bottom: 1px solid rgba(255, 255, 255, 0.12);
                    border-radius: 19px;
                }}
                QFrame#islandCapsule:hover {{
                    background: qlineargradient(x1:0, y1:0, x2:0, y2:1,
                        stop:0 rgba(255, 255, 255, 0.25),
                        stop:0.10 rgba(22, 26, 42, {hover_alpha:.2f}),
                        stop:1 rgba(10, 14, 26, {hover_alpha * 0.9:.2f}));
                    border: 1px solid rgba(100, 210, 255, 0.55);
                    border-top: 1.5px solid rgba(100, 210, 255, 0.85);
                }}
            """)

    # -------------------------------------------------------------------------
    # 1. PAGE 0: TINY DYNAMIC ISLAND PILL (215px x 38px, ~2" x 1", CUTE & ALIVE)
    # -------------------------------------------------------------------------
    def build_tiny_pill(self):
        layout = QHBoxLayout(self.tiny_widget)
        layout.setContentsMargins(10, 0, 8, 0)
        layout.setSpacing(6)

        # 1. Cute Alive Animated Companion Eye (Breathing & Blinking)
        self.mini_lens = CuteAliveLensWidget()
        self.mini_lens.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        layout.addWidget(self.mini_lens)

        # 2. Glowing Privacy Status LED Dot
        self.mini_status_dot = QLabel()
        self.mini_status_dot.setFixedSize(6, 6)
        self.mini_status_dot.setStyleSheet("background-color: #ff453a; border-radius: 3px;")
        self.mini_status_dot.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        layout.addWidget(self.mini_status_dot)

        # 3. Title Label (with crisp text drop shadow for legibility over bright wallpapers)
        self.lbl_name = QLabel("IoT Box")
        self.lbl_name.setStyleSheet("font-size: 11px; font-weight: 800; color: #ffffff;")
        self.lbl_name.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        effect = QGraphicsDropShadowEffect(self)
        effect.setBlurRadius(6)
        effect.setColor(QColor(0, 0, 0, 220))
        effect.setOffset(0, 1)
        self.lbl_name.setGraphicsEffect(effect)
        layout.addWidget(self.lbl_name)

        # 4. Cute Mini Equalizer (Dances during serial / audio playback)
        self.mini_eq = MiniEqualizerWidget()
        self.mini_eq.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        layout.addWidget(self.mini_eq)

        # 5. Port Chip (Dynamic Glass Pill badge in Notch)
        self.mini_port_lbl = QLabel("🔍 Searching...")
        self.mini_port_lbl.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.mini_port_lbl.setStyleSheet("""
            background-color: rgba(255, 159, 10, 0.16);
            border: 1px solid rgba(255, 159, 10, 0.45);
            color: #ff9f0a; font-size: 9px; font-weight: 700;
            padding: 1px 6px; border-radius: 7px;
        """)
        self.mini_port_lbl.setToolTip("Auto Port Search: Active\nScanning for ESP32 / USB Serial device...")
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

        # ---------------------------------------------------------------------
        # ROW 1: TOP TITLE & WINDOW MANAGEMENT BAR (Draggable)
        # ---------------------------------------------------------------------
        top_bar = DraggableHeaderBar(self)
        top_bar_layout = QHBoxLayout(top_bar)
        top_bar_layout.setContentsMargins(0, 0, 0, 2)
        top_bar_layout.setSpacing(10)

        # Brand Icon & Title
        brand_icon = CuteAliveLensWidget()
        brand_icon.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        top_bar_layout.addWidget(brand_icon)

        title_lbl = QLabel("IoT Box Dynamic Studio")
        title_lbl.setStyleSheet("font-size: 13px; font-weight: 800; color: #ffffff;")
        title_lbl.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        top_bar_layout.addWidget(title_lbl)

        self.lbl_board_chip = QLabel("ESP32-WROOM-32")
        self.lbl_board_chip.setStyleSheet("""
            background: qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #0a84ff, stop:1 #bf5af2);
            color: #fff; font-size: 9.5px; font-weight: 800; padding: 3px 8px; border-radius: 6px;
        """)
        self.lbl_board_chip.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        top_bar_layout.addWidget(self.lbl_board_chip)

        # Grab handle centered in title bar
        top_bar_layout.addStretch()
        grab_handle = QFrame()
        grab_handle.setFixedSize(48, 4)
        grab_handle.setStyleSheet("background-color: rgba(255, 255, 255, 0.35); border-radius: 2px;")
        grab_handle.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents, True)
        top_bar_layout.addWidget(grab_handle)
        top_bar_layout.addStretch()

        # Window controls (cleanly spaced, safely separated from tools!)
        btn_glass = QPushButton("🔮 Glass")
        btn_glass.setToolTip("Adjust Notch & HUD Glass Transparency")
        btn_glass.setStyleSheet(self.get_translucent_pill_qss())
        btn_glass.clicked.connect(lambda: self.show_transparency_menu(btn_glass.mapToGlobal(QPoint(0, btn_glass.height() + 4))))
        top_bar_layout.addWidget(btn_glass)

        btn_snap = QPushButton("🎯 Snap Under Camera")
        btn_snap.setToolTip("Center island under the laptop webcam (Ctrl+0)")
        btn_snap.setStyleSheet(self.get_translucent_pill_qss())
        btn_snap.clicked.connect(lambda: self.snap_to_camera(True))
        top_bar_layout.addWidget(btn_snap)

        btn_switch = QPushButton("🖥️ Switch Monitor")
        btn_switch.setToolTip("Toggle between Laptop screen and external LG UltraGear monitor (Ctrl+M)")
        btn_switch.setStyleSheet(self.get_translucent_pill_qss())
        btn_switch.clicked.connect(self.switch_screen)
        top_bar_layout.addWidget(btn_switch)

        btn_min = QPushButton("⤡ Minimize to Notch")
        btn_min.setToolTip("Collapse back to tiny 2x1 dynamic island pill (Esc)")
        btn_min.setStyleSheet("""
            QPushButton {
                background-color: rgba(255, 255, 255, 0.10); color: #fff;
                border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 8px;
                padding: 5px 12px; font-weight: 700; font-size: 11px;
            }
            QPushButton:hover { background-color: rgba(255, 255, 255, 0.20); }
        """)
        btn_min.clicked.connect(self.collapse_hud)
        top_bar_layout.addWidget(btn_min)

        btn_close_top = QPushButton("✕ Exit")
        btn_close_top.setToolTip("Close Studio completely")
        btn_close_top.setStyleSheet("""
            QPushButton {
                background-color: rgba(255, 69, 58, 0.2); color: #ff453a;
                border: 1px solid rgba(255, 69, 58, 0.35); border-radius: 8px;
                padding: 5px 12px; font-size: 11px; font-weight: 800;
            }
            QPushButton:hover { background-color: rgba(255, 69, 58, 0.5); color: #fff; }
        """)
        btn_close_top.clicked.connect(self.close_app)
        top_bar_layout.addWidget(btn_close_top)

        layout.addWidget(top_bar)

        # ---------------------------------------------------------------------
        # ROW 2: DEDICATED HARDWARE, BOARD & BUILD TOOLBAR
        # ---------------------------------------------------------------------
        toolbar = QFrame()
        toolbar.setStyleSheet("""
            QFrame {
                background-color: rgba(20, 20, 28, 0.65);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 12px;
                padding: 4px;
            }
        """)
        tb_layout = QHBoxLayout(toolbar)
        tb_layout.setContentsMargins(10, 6, 10, 6)
        tb_layout.setSpacing(8)

        # Board Selector (User requested board choice option!)
        lbl_b = QLabel("Board:")
        lbl_b.setStyleSheet("font-size: 11px; font-weight: 700; color: #8e8e93;")
        tb_layout.addWidget(lbl_b)

        self.cb_boards = QComboBox()
        self.cb_boards.setFixedWidth(180)
        self.cb_boards.setStyleSheet(self.get_translucent_input_qss())
        self.cb_boards.addItem("ESP32 Dev Module (WROOM)", "esp32dev")
        self.cb_boards.addItem("ESP32-S3 DevKit-C", "esp32-s3-devkitc-1")
        self.cb_boards.addItem("ESP32-C3 DevKit-M", "esp32-c3-devkitm-1")
        self.cb_boards.addItem("NodeMCU-32S", "nodemcu-32s")
        self.cb_boards.addItem("ESP32-CAM AI-Thinker", "esp32cam")
        self.cb_boards.currentIndexChanged.connect(self.on_board_changed)
        tb_layout.addWidget(self.cb_boards)

        # Port Selector
        lbl_p = QLabel("Port:")
        lbl_p.setStyleSheet("font-size: 11px; font-weight: 700; color: #8e8e93;")
        tb_layout.addWidget(lbl_p)

        self.cb_ports = QComboBox()
        self.cb_ports.setFixedWidth(150)
        self.cb_ports.setStyleSheet(self.get_translucent_input_qss())
        self.cb_ports.currentIndexChanged.connect(self.on_port_combo_changed)
        tb_layout.addWidget(self.cb_ports)

        btn_refresh = QPushButton("🔄")
        btn_refresh.setFixedWidth(28)
        btn_refresh.setToolTip("Force immediate hardware port rescan (F5)")
        btn_refresh.setStyleSheet(self.get_translucent_pill_qss())
        btn_refresh.clicked.connect(self.force_port_rescan)
        tb_layout.addWidget(btn_refresh)

        # Auto Search Toggle Pill Button
        self.btn_auto_search = QPushButton("🔍 Auto: ON")
        self.btn_auto_search.setToolTip("Auto Port Search: ON (Continuously scanning for plugged devices). Click to toggle.")
        self.btn_auto_search.setStyleSheet("""
            QPushButton {
                background-color: rgba(10, 132, 255, 0.22);
                color: #64d2ff;
                border: 1px solid rgba(100, 210, 255, 0.6);
                border-radius: 8px;
                padding: 5px 8px;
                font-size: 11px;
                font-weight: 700;
            }
            QPushButton:hover {
                background-color: rgba(10, 132, 255, 0.38);
            }
        """)
        self.btn_auto_search.clicked.connect(self.toggle_auto_search)
        tb_layout.addWidget(self.btn_auto_search)

        # Auto-Connect Checkbox
        self.chk_auto_connect = QCheckBox("⚡ Auto-Connect")
        self.chk_auto_connect.setToolTip("Automatically connect serial when ESP32 is detected")
        self.chk_auto_connect.setStyleSheet("color: #8e8e93; font-size: 11px; font-weight: 600;")
        self.chk_auto_connect.setChecked(self.auto_connect_enabled)
        self.chk_auto_connect.toggled.connect(self.on_auto_connect_toggled)
        tb_layout.addWidget(self.chk_auto_connect)

        # Baud
        self.cb_baud = QComboBox()
        self.cb_baud.setFixedWidth(85)
        self.cb_baud.addItems(["115200", "9600", "57600", "230400", "921600"])
        self.cb_baud.setStyleSheet(self.get_translucent_input_qss())
        tb_layout.addWidget(self.cb_baud)

        # Connect
        self.btn_connect = QPushButton("🔌 Connect")
        self.btn_connect.setStyleSheet("""
            QPushButton {
                background-color: #0a84ff; color: #fff; border: none;
                border-radius: 8px; padding: 5px 12px; font-weight: 700; font-size: 11.5px;
            }
            QPushButton:hover { background-color: #0071e3; }
        """)
        self.btn_connect.clicked.connect(self.toggle_connection)
        tb_layout.addWidget(self.btn_connect)

        tb_layout.addStretch()

        # Build & Upload Tools
        btn_build = QPushButton("🔨 Build")
        btn_build.setToolTip("Incremental fast compile (Ctrl+B)")
        btn_build.setStyleSheet(self.get_translucent_pill_qss())
        btn_build.clicked.connect(self.trigger_build)
        tb_layout.addWidget(btn_build)

        btn_upload = QPushButton("⚡ Upload")
        btn_upload.setToolTip("Flash firmware to target board (Ctrl+U)")
        btn_upload.setStyleSheet("""
            QPushButton {
                background-color: #30d158; color: #000; border: none;
                border-radius: 8px; padding: 5px 14px; font-weight: 800; font-size: 11.5px;
            }
            QPushButton:hover { background-color: #28b84d; }
        """)
        btn_upload.clicked.connect(self.trigger_upload)
        tb_layout.addWidget(btn_upload)

        btn_reset = QPushButton("🔄 Reset ESP32")
        btn_reset.setToolTip("Pulse DTR/RTS to restart microcontroller")
        btn_reset.setStyleSheet(self.get_translucent_pill_qss())
        btn_reset.clicked.connect(self.trigger_reset)
        tb_layout.addWidget(btn_reset)

        btn_unlock = QPushButton("🔓 Unlock COM")
        btn_unlock.setToolTip("Kill any stuck monitor/build process locking COM port")
        btn_unlock.setStyleSheet(self.get_translucent_pill_qss())
        btn_unlock.clicked.connect(self.free_conflicting_ports)
        tb_layout.addWidget(btn_unlock)

        layout.addWidget(toolbar)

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

        self.sb_part = QLabel("FLASH: 3MB HUGE APP | ESP32-WROOM-32")
        self.sb_part.setStyleSheet("font-size: 11px; color: #8e8e93;")
        sb_layout.addWidget(self.sb_part)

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
        self.rf_bars = SignalRFBarsWidget()
        self.lbl_carrier = self.create_kpi_tile("CARRIER", "Airtel 4G", "#ffffff")
        self.lbl_sim = self.create_kpi_tile("SIM STATE", "Active Matrix", "#30d158")
        kpi_row.addWidget(self.lbl_csq)
        kpi_row.addWidget(self.rf_bars)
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

        # Right Sub-Column: Soundbox Audio Studio
        col_audio = QFrame()
        col_audio.setStyleSheet(self.get_translucent_card_qss())
        lay_audio = QVBoxLayout(col_audio)
        lay_audio.setContentsMargins(12, 12, 12, 12)
        lay_audio.setSpacing(8)

        lbl_a_hdr = QLabel("🔔 SOUNDBOX AUDIO & UPI VOICE STUDIO")
        lbl_a_hdr.setStyleSheet("font-size: 11px; font-weight: 800; color: #bf5af2;")
        lay_audio.addWidget(lbl_a_hdr)

        sound_btns = [
            ("💰 ₹100 Payment Received (Paytm/PhonePe)", "paytm_success", "play"),
            ("🔔 UPI 2-Tone Ding-Dong Alert", "upi_dingdong", "play"),
            ("🌐 4G Network Online Ready Fanfare", "fanfare", "play"),
            ("⚠️ Soundbox Battery Low Alert (15%)", "battery_low", "play"),
            ("🔈 1kHz Reference Hardware Chirp", "beep1k", "beep"),
        ]
        for title, sound_id, cmd in sound_btns:
            btn = QPushButton(f"{title}  [{cmd}]")
            btn.setStyleSheet(self.get_cmd_btn_qss("#bf5af2" if "Payment" in title or "UPI" in title else None))
            def _make_trigger(sid=sound_id, c=cmd):
                return lambda: self.trigger_soundbox_melody(sid, c)
            btn.clicked.connect(_make_trigger(sound_id, cmd))
            lay_audio.addWidget(btn)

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

    def trigger_soundbox_melody(self, sound_id, cmd):
        play_sound_async(sound_id)
        self.serial_thread.send_cmd(cmd)
        self.mini_eq.trigger_activity()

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
    # TAB 2: LIVE SERIAL STREAM & QUICK AT MACROS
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

        self.lbl_traffic = QLabel("RX: 0.0 B | TX: 0.0 B")
        self.lbl_traffic.setStyleSheet("""
            color: #64d2ff; font-size: 10px; font-weight: 700;
            background: rgba(10, 132, 255, 0.16); padding: 3px 8px; border-radius: 6px;
        """)
        top.addWidget(self.lbl_traffic)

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

        # Quick AT Macro bar
        macro_row = QHBoxLayout()
        macro_row.setSpacing(6)
        macros = [
            ("SIM PIN?", "AT+CPIN?"),
            ("Signal CSQ", "AT+CSQ"),
            ("Network", "AT+CREG?"),
            ("4G Band", "AT+QNWINFO"),
            ("Battery CBC", "AT+CBC"),
            ("Ping Google", 'AT+QPING=1,"8.8.8.8"')
        ]
        for name, cmd in macros:
            m_btn = QPushButton(name)
            m_btn.setStyleSheet("""
                QPushButton {
                    background-color: rgba(255, 255, 255, 0.06); color: #64d2ff;
                    border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 6px;
                    padding: 3px 8px; font-size: 10.5px; font-weight: 700;
                }
                QPushButton:hover { background-color: rgba(10, 132, 255, 0.3); color: #fff; }
            """)
            m_btn.clicked.connect(lambda _, c=cmd: self.serial_thread.send_cmd(c))
            macro_row.addWidget(m_btn)
        macro_row.addStretch()
        layout.addLayout(macro_row)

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
    # RESIZING & DOCKING (MULTI-MONITOR SPRING EXPAND / COLLAPSE ANIMATION)
    # -------------------------------------------------------------------------
    def expand_hud(self):
        if self.is_expanded:
            return
        self.is_expanded = True
        play_sound_async("expand")

        # Stay on the EXACT SAME active monitor screen!
        cur_screen = self.get_current_screen()
        s_geo = cur_screen.geometry()

        target_w = min(self.hud_w, s_geo.width() - 40)
        target_h = min(self.hud_h, s_geo.height() - 60)
        cur_mid_x = self.x() + self.width() // 2

        target_x = max(s_geo.x() + 10, min(cur_mid_x - target_w // 2, s_geo.x() + s_geo.width() - target_w - 10))
        target_y = max(s_geo.y() + 8, min(self.y(), s_geo.y() + s_geo.height() - target_h - 10))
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
        play_sound_async("collapse")

        # Collapse strictly on the SAME active monitor screen!
        cur_screen = self.get_current_screen()
        s_geo = cur_screen.geometry()

        target_w = self.pill_w
        target_h = self.pill_h
        cur_mid_x = self.x() + self.width() // 2

        target_x = max(s_geo.x() + 10, min(cur_mid_x - target_w // 2, s_geo.x() + s_geo.width() - target_w - 10))
        target_y = max(s_geo.y() + 8, min(self.y(), s_geo.y() + s_geo.height() - target_h - 10))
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
        reply = QMessageBox.question(
            self,
            "Exit IoT Box Studio",
            "Are you sure you want to exit IoT Box Dynamic Studio?\n(Click 'No' to stay open, or 'Minimize' to hide into camera notch)",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.No
        )
        if reply == QMessageBox.StandardButton.Yes:
            if hasattr(self, "port_scanner"):
                self.port_scanner.stop()
            self.serial_thread.disconnect_port()
            QApplication.quit()

    def closeEvent(self, event):
        if hasattr(self, "port_scanner"):
            self.port_scanner.stop()
        self.serial_thread.disconnect_port()
        super().closeEvent(event)

    def on_board_changed(self, idx):
        board_id = self.cb_boards.currentData()
        board_name = self.cb_boards.currentText()
        short_name = board_name.split('(')[0].strip()
        self.lbl_board_chip.setText(short_name)
        self.sb_part.setText(f"TARGET: {board_name} [{board_id}]")
        self.on_serial_line(f"🎯 Target Board switched to: {board_name} ({board_id})\n", "info")

    # -------------------------------------------------------------------------
    # HARDWARE PORT AUTO-SEARCH, NOTCH DISPLAY & SERIAL METHODS
    # -------------------------------------------------------------------------
    def update_notch_port_chip(self, state, port_name=None, detail=""):
        """
        Dynamically update the glass badge in the tiny Dynamic Island Camera Notch.
        States:
          - 'connected': Emerald green glow, connected port name & baud
          - 'detected': Vibrant cyan/blue pill badge, auto-selected COM port
          - 'searching': Soft amber pill with animated search pulse
          - 'off': Subtle gray pill
        """
        if state == "connected":
            p = port_name or (self.serial_thread.port if self.serial_thread and self.serial_thread.port else (self.detected_port or "Connected"))
            self.mini_port_lbl.setText(f"🟢 {p}")
            self.mini_port_lbl.setStyleSheet("""
                background-color: rgba(48, 209, 88, 0.22);
                border: 1px solid #30d158;
                color: #30d158; font-size: 9.5px; font-weight: 700;
                padding: 1px 6px; border-radius: 7px;
            """)
            baud = getattr(self.serial_thread, "baud", 115200)
            self.mini_port_lbl.setToolTip(f"Connected: {p} ({baud} baud)\nClick notch to expand cockpit")
            self.mini_status_dot.setStyleSheet("background-color: #30d158; border-radius: 3px;")
        elif state == "detected":
            p = port_name or self.detected_port or "Ready"
            self.mini_port_lbl.setText(f"⚡ {p}")
            self.mini_port_lbl.setStyleSheet("""
                background-color: rgba(10, 132, 255, 0.25);
                border: 1px solid rgba(100, 210, 255, 0.65);
                color: #64d2ff; font-size: 9.5px; font-weight: 700;
                padding: 1px 6px; border-radius: 7px;
            """)
            tt = f"Detected: {p}"
            if detail:
                tt += f" ({detail})"
            tt += "\nClick notch to expand & connect"
            self.mini_port_lbl.setToolTip(tt)
            self.mini_status_dot.setStyleSheet("background-color: #64d2ff; border-radius: 3px;")
        elif state == "searching":
            self.mini_port_lbl.setText("🔍 Searching...")
            self.mini_port_lbl.setStyleSheet("""
                background-color: rgba(255, 159, 10, 0.16);
                border: 1px solid rgba(255, 159, 10, 0.45);
                color: #ff9f0a; font-size: 9px; font-weight: 700;
                padding: 1px 5px; border-radius: 7px;
            """)
            self.mini_port_lbl.setToolTip("Auto Port Search: Active\nScanning continuously for ESP32 / USB Serial device...")
            self.mini_status_dot.setStyleSheet("background-color: #ff9f0a; border-radius: 3px;")
        else:
            self.mini_port_lbl.setText("No Port")
            self.mini_port_lbl.setStyleSheet("""
                background-color: rgba(255, 255, 255, 0.08);
                border: 1px solid rgba(255, 255, 255, 0.15);
                color: #8e8e93; font-size: 9.5px; font-weight: 700;
                padding: 1px 6px; border-radius: 7px;
            """)
            self.mini_port_lbl.setToolTip("No COM port detected. Click 🔄 to rescan.")
            self.mini_status_dot.setStyleSheet("background-color: #ff453a; border-radius: 3px;")

    def on_search_tick(self, tick):
        """Animates search dots in the notch camera pill when no port is connected."""
        if not self.cached_ports and not self.serial_thread.running and self.auto_search_enabled:
            dots = "." * ((tick % 3) + 1)
            self.mini_port_lbl.setText(f"🔍 Search{dots}")

    def on_ports_changed(self, ports, best_port, is_changed, is_new_device, best_desc):
        """Called automatically whenever the USB hardware port list changes."""
        prev_selection = self.cb_ports.currentData() if hasattr(self, "cb_ports") else None
        self.cached_ports = ports

        if not hasattr(self, "cb_ports"):
            return

        self.cb_ports.blockSignals(True)
        self.cb_ports.clear()

        if not ports:
            self.cb_ports.addItem("🔍 Searching for ESP32...", None)
            self.cb_ports.blockSignals(False)
            self.detected_port = None
            self.detected_desc = ""

            # If we were previously connected, the USB cable was unplugged!
            if self.serial_thread.running:
                lost_port = self.serial_thread.port
                self.serial_thread.disconnect_port()
                self.btn_connect.setText("🔌 Connect")
                self.btn_connect.setStyleSheet("background-color: #0a84ff; color: #fff; border-radius: 8px; padding: 5px 12px; font-weight: 700;")
                self.on_serial_line(f"⚠️ Port {lost_port} was unplugged. Serial connection closed.\n", "warn")
                play_sound_async("battery_low")

            if self.auto_search_enabled:
                self.update_notch_port_chip("searching")
                self.sb_port.setText("PORT: Auto-searching for ESP32...")
            else:
                self.update_notch_port_chip("off")
                self.sb_port.setText("PORT: No ports detected")
            return

        # Check if connected port was pulled out while other ports still exist
        if self.serial_thread.running and self.serial_thread.port not in [p.device for p in ports]:
            lost_port = self.serial_thread.port
            self.serial_thread.disconnect_port()
            self.btn_connect.setText("🔌 Connect")
            self.btn_connect.setStyleSheet("background-color: #0a84ff; color: #fff; border-radius: 8px; padding: 5px 12px; font-weight: 700;")
            self.on_serial_line(f"⚠️ Port {lost_port} was unplugged. Serial disconnected.\n", "warn")
            play_sound_async("battery_low")

        selected_idx = 0
        target_port = best_port
        target_desc = best_desc

        for i, p in enumerate(ports):
            clean_desc = p.description.split('(')[0].strip() if p.description else "Serial"
            display = f"{p.device} ({clean_desc})"
            self.cb_ports.addItem(display, p.device)

            if prev_selection and p.device == prev_selection and not is_new_device:
                selected_idx = i
                target_port = p.device
                target_desc = clean_desc
            elif p.device == best_port and (prev_selection is None or is_new_device or prev_selection not in [x.device for x in ports]):
                selected_idx = i
                target_port = p.device
                target_desc = clean_desc

        self.cb_ports.setCurrentIndex(selected_idx)
        self.cb_ports.blockSignals(False)

        self.detected_port = target_port
        self.detected_desc = target_desc

        if self.serial_thread.running:
            self.update_notch_port_chip("connected", self.serial_thread.port)
            self.sb_port.setText(f"PORT: {self.serial_thread.port} Connected ({self.serial_thread.baud})")
        else:
            self.update_notch_port_chip("detected", target_port, target_desc)
            self.sb_port.setText(f"PORT: {target_port} (Detected - Ready)")

        if is_new_device:
            self.on_serial_line(f"🔌 Auto-detected device: {target_port} ({target_desc})\n", "ok")
            play_sound_async("pop")
            self.mini_lens.set_mood("HAPPY")
            QTimer.singleShot(2200, lambda: self.mini_lens.set_mood("HAPPY" if self.serial_thread.running else "NORMAL"))

            if self.auto_connect_enabled and not self.serial_thread.running:
                baud = int(self.cb_baud.currentText())
                self.on_serial_line(f"⚡ Auto-connecting to {target_port} at {baud} baud...\n", "info")
                QTimer.singleShot(400, self.toggle_connection)

    def force_port_rescan(self):
        """Forces an immediate background scan of COM ports."""
        self.on_serial_line("🔄 Rescanning available COM ports...\n", "info")
        self.port_scanner.force_scan()

    def refresh_ports(self):
        """Legacy helper now seamlessly routed to the intelligent port auto-scanner."""
        self.force_port_rescan()

    def on_port_combo_changed(self, idx):
        if idx < 0:
            return
        port = self.cb_ports.currentData()
        if port and not self.serial_thread.running:
            chip_info = self.cb_ports.currentText()
            self.detected_port = port
            self.update_notch_port_chip("detected", port, chip_info)
            self.sb_port.setText(f"PORT: {port} (Selected)")

    def toggle_auto_search(self):
        self.auto_search_enabled = not self.auto_search_enabled
        self.port_scanner.set_enabled(self.auto_search_enabled)
        self.update_auto_search_button_ui()
        if self.auto_search_enabled:
            self.on_serial_line("🔍 Auto port search enabled (Scanning continuously).\n", "ok")
            self.port_scanner.force_scan()
        else:
            self.on_serial_line("⏸ Auto port search paused.\n", "warn")
            if not self.serial_thread.running and not self.cb_ports.currentData():
                self.update_notch_port_chip("off")

    def update_auto_search_button_ui(self):
        if not hasattr(self, "btn_auto_search"):
            return
        if self.auto_search_enabled:
            self.btn_auto_search.setText("🔍 Auto: ON")
            self.btn_auto_search.setStyleSheet("""
                QPushButton {
                    background-color: rgba(10, 132, 255, 0.22);
                    color: #64d2ff;
                    border: 1px solid rgba(100, 210, 255, 0.6);
                    border-radius: 8px;
                    padding: 5px 8px;
                    font-size: 11px;
                    font-weight: 700;
                }
                QPushButton:hover {
                    background-color: rgba(10, 132, 255, 0.38);
                }
            """)
            self.btn_auto_search.setToolTip("Auto Port Search: ON (Scanning continuously). Click to pause.")
        else:
            self.btn_auto_search.setText("🔍 Auto: OFF")
            self.btn_auto_search.setStyleSheet("""
                QPushButton {
                    background-color: rgba(255, 255, 255, 0.06);
                    color: #8e8e93;
                    border: 1px solid rgba(255, 255, 255, 0.12);
                    border-radius: 8px;
                    padding: 5px 8px;
                    font-size: 11px;
                    font-weight: 600;
                }
                QPushButton:hover {
                    background-color: rgba(255, 255, 255, 0.12);
                    color: #fff;
                }
            """)
            self.btn_auto_search.setToolTip("Auto Port Search: OFF. Click to resume continuous search.")

    def on_auto_connect_toggled(self, checked):
        self.auto_connect_enabled = checked
        msg = "enabled" if self.auto_connect_enabled else "disabled"
        self.on_serial_line(f"⚡ Auto-connect on detection {msg}.\n", "info")
        if self.auto_connect_enabled and not self.serial_thread.running:
            port = self.cb_ports.currentData() or self.detected_port
            if port:
                self.toggle_connection()

    def toggle_auto_connect(self):
        self.auto_connect_enabled = not self.auto_connect_enabled
        if hasattr(self, "chk_auto_connect"):
            self.chk_auto_connect.blockSignals(True)
            self.chk_auto_connect.setChecked(self.auto_connect_enabled)
            self.chk_auto_connect.blockSignals(False)
        self.on_auto_connect_toggled(self.auto_connect_enabled)

    def toggle_connection(self):
        if self.serial_thread.running:
            self.serial_thread.disconnect_port()
            self.btn_connect.setText("🔌 Connect")
            self.btn_connect.setStyleSheet("background-color: #0a84ff; color: #fff; border-radius: 8px; padding: 5px 12px; font-weight: 700;")
        else:
            port = self.cb_ports.currentData()
            if not port and self.detected_port:
                port = self.detected_port
            baud = int(self.cb_baud.currentText())
            if not port:
                QMessageBox.warning(self, "No Port", "Please plug in an ESP32 or wait for Auto Port Search to detect a COM port.")
                return
            ok, msg = self.serial_thread.connect_port(port, baud)
            if ok:
                self.btn_connect.setText("Disconnect")
                self.btn_connect.setStyleSheet("background-color: #ff453a; color: #fff; border-radius: 8px; padding: 5px 12px; font-weight: 700;")

    def on_serial_status(self, connected, label):
        if connected:
            self.mini_lens.set_mood("HAPPY")
            self.update_notch_port_chip("connected", self.serial_thread.port)
            self.sb_port.setText(f"PORT: {label}")
        else:
            self.mini_lens.set_mood("NORMAL")
            port = self.cb_ports.currentData() or self.detected_port
            if port:
                self.update_notch_port_chip("detected", port, self.detected_desc)
                self.sb_port.setText(f"PORT: {port} (Ready)")
            elif self.auto_search_enabled:
                self.update_notch_port_chip("searching")
                self.sb_port.setText("PORT: Auto-searching for ESP32...")
            else:
                self.update_notch_port_chip("off")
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

        self.bytes_rx += len(text)
        self.lbl_traffic.setText(f"RX: {format_bytes(self.bytes_rx)} | TX: {format_bytes(self.bytes_tx)}")
        self.mini_eq.trigger_activity()

        # Dynamic CSQ detection
        if "CSQ:" in text:
            m = re.search(r"CSQ:\s*(\d+)", text)
            if m:
                try:
                    val = int(m.group(1))
                    child = self.lbl_csq.findChildren(QLabel)[1]
                    child.setText(f"{val} / 31")
                    self.rf_bars.set_csq(val)
                except Exception:
                    pass

    def send_user_command(self):
        cmd = self.cmd_input.text().strip()
        if cmd:
            self.history.append(cmd)
            self.history_idx = len(self.history)
            self.bytes_tx += len(cmd) + 2
            self.lbl_traffic.setText(f"RX: {format_bytes(self.bytes_rx)} | TX: {format_bytes(self.bytes_tx)}")
            self.serial_thread.send_cmd(cmd)
            self.mini_eq.trigger_activity()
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
        self.mini_lens.set_mood("BUSY")
        self.build_console.clear()
        env = self.cb_boards.currentData() or "esp32dev"
        self.build_console.append(f"🔨 Starting PlatformIO incremental compile for [{env}]...\n")
        self.build_worker = BuildWorkerThread(action="build", board_env=env)
        self.build_worker.output_line.connect(self.build_console.append)
        self.build_worker.build_finished.connect(self.on_build_done)
        self.build_worker.start()

    def trigger_upload(self):
        self.tabs_main.setCurrentIndex(2)
        self.mini_lens.set_mood("BUSY")
        self.build_console.clear()

        was_connected = self.serial_thread.running
        port = self.cb_ports.currentData()
        env = self.cb_boards.currentData() or "esp32dev"
        if was_connected:
            self.serial_thread.disconnect_port()
            self.build_console.append("🔌 Released COM port lock for upload...\n")

        self.build_console.append(f"⚡ Flashing target via PlatformIO [Board: {env} | Port: {port or 'Auto'}]...\n")
        self.upload_worker = BuildWorkerThread(action="upload", port=port, board_env=env)
        self.upload_worker.output_line.connect(self.build_console.append)
        self.upload_worker.build_finished.connect(lambda ok, msg: self.on_upload_done(ok, msg, was_connected, port))
        self.upload_worker.start()

    def on_build_done(self, success, msg):
        self.mini_lens.set_mood("HAPPY" if success else "NORMAL")
        self.build_console.append(f"\n{'='*50}\n[{msg}]\n{'='*50}\n")
        if success:
            play_sound_async("fanfare")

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
        QShortcut(QKeySequence("Ctrl+M"), self, self.switch_screen)
        QShortcut(QKeySequence("Ctrl+0"), self, lambda: self.snap_to_camera(True))
        QShortcut(QKeySequence("Ctrl+G"), self, lambda: self.show_transparency_menu(self.pos() + QPoint(100, 30)))
        QShortcut(QKeySequence("F5"), self, self.force_port_rescan)
        QShortcut(QKeySequence("Ctrl+R"), self, self.force_port_rescan)
        QShortcut(QKeySequence("Ctrl+P"), self, self.toggle_auto_search)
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
    app.setQuitOnLastWindowClosed(False)
    app.setStyle("Fusion")

    window = TinyDynamicIslandWindow()
    window.show()

    print("=" * 72)
    print("      [IOT BOX] CUTE ALIVE DYNAMIC ISLAND & HUD READY      ")
    print("=" * 72)
    print(" [OK] Cute Alive Island (215x38, ~2\" x 1\") with Breathing Eye & Equalizer.")
    print(" [OK] Multi-Monitor Aware: Auto-centers under camera on primary screen.")
    print(" [OK] Maximizes & Collapses strictly within the active monitor screen.")
    print(" [OK] Features: 5-Bar Signal Meter, Soundbox Chimes, Traffic Counter, AT Macros.")
    print(" [TIP] Click pill to expand; [Ctrl+0] Snap to Camera; [Ctrl+M] Switch Screen.")
    print("=" * 72)

    sys.exit(app.exec())


if __name__ == "__main__":
    main()
