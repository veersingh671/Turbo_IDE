#!/usr/bin/env python3
"""
==============================================================================
               ⚡ IoT Micro IDE - Universal Microcontroller Studio
                 & One-Click PlatformIO Environment Maker
==============================================================================
A native, high-performance Windows IDE for Microcontrollers:
  - Universal: Works with ANY standalone .ino file or C++ sketch
  - One-Click Environment Maker: Automatically configures PlatformIO for
    ESP32, ESP32-S3, ESP32-C3, ESP8266, Arduino Uno/Nano/Mega, RP2040 Pico, STM32!
  - Drag-and-Drop: Drop any .ino or sketch folder to open and flash immediately
  - 2-3 Second Incremental Compiler & Smart Port Auto-Release Flasher
  - Full Interactive Embedded PowerShell / CMD Terminal with PATH injection
  - Live Bidirectional Serial Monitor with ANSI Colors & DTR/RTS Reset
  - Customizable Hardware Diagnostic AT & Command Macros
==============================================================================
"""

import os
import sys
import re
import time
import subprocess
import threading
import configparser
import shutil

# Configure UTF-8 encoding on Windows
if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
        sys.stderr.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass

import serial
import serial.tools.list_ports as list_ports
import zipfile

from PyQt6.QtWidgets import (
    QApplication, QMainWindow, QWidget, QVBoxLayout, QHBoxLayout,
    QLabel, QPushButton, QComboBox, QCheckBox, QTextEdit, QPlainTextEdit,
    QFrame, QSplitter, QFileDialog, QMessageBox, QLineEdit, QTabWidget,
    QSizePolicy, QMenu, QToolBar, QStatusBar, QTreeView,
    QDialog, QToolButton, QTabBar, QInputDialog, QScrollArea
)
from PyQt6.QtCore import (
    Qt, QThread, pyqtSignal, QPoint, QSize, QTimer, QProcess, QProcessEnvironment,
    QRect, QRegularExpression
)
from PyQt6.QtGui import (
    QFont, QColor, QPainter, QPen, QBrush, QTextCursor, QTextCharFormat,
    QKeySequence, QShortcut, QSyntaxHighlighter, QTextFormat, QIcon, QAction,
    QFileSystemModel, QTextDocument
)

# Root path fallback
DEFAULT_WORKSPACE = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PIO_DIR = os.path.expanduser(r"~\.platformio\penv\Scripts")
PIO_EXE = os.path.join(PIO_DIR, "pio.exe")
if not os.path.exists(PIO_EXE):
    PIO_EXE = "pio"  # Fallback to PATH

# ==============================================================================
# BOARD PRESETS CATALOG (FOR 1-CLICK ENVIRONMENT CREATION)
# ==============================================================================
BOARD_PRESETS = {
    "ESP32 Dev Module (WROOM-32)": {
        "env": "esp32dev",
        "platform": "espressif32",
        "board": "esp32dev",
        "framework": "arduino",
        "upload_speed": "921600",
        "monitor_speed": "115200",
        "extra": "board_build.partitions = huge_app.csv\nbuild_flags = -std=gnu++17 -DCORE_DEBUG_LEVEL=3\n"
    },
    "ESP32-S3 DevKit": {
        "env": "esp32-s3-devkitc-1",
        "platform": "espressif32",
        "board": "esp32-s3-devkitc-1",
        "framework": "arduino",
        "upload_speed": "921600",
        "monitor_speed": "115200",
        "extra": "board_build.partitions = huge_app.csv\nbuild_flags = -std=gnu++17 -DARDUINO_USB_CDC_ON_BOOT=1\n"
    },
    "ESP32-C3 DevKit": {
        "env": "esp32-c3-devkitm-1",
        "platform": "espressif32",
        "board": "esp32-c3-devkitm-1",
        "framework": "arduino",
        "upload_speed": "921600",
        "monitor_speed": "115200",
        "extra": "build_flags = -std=gnu++17 -DARDUINO_USB_CDC_ON_BOOT=1\n"
    },
    "NodeMCU ESP-32S": {
        "env": "nodemcu-32s",
        "platform": "espressif32",
        "board": "nodemcu-32s",
        "framework": "arduino",
        "upload_speed": "921600",
        "monitor_speed": "115200",
        "extra": "board_build.partitions = huge_app.csv\n"
    },
    "ESP8266 NodeMCU 1.0 (ESP-12E)": {
        "env": "nodemcuv2",
        "platform": "espressif8266",
        "board": "nodemcuv2",
        "framework": "arduino",
        "upload_speed": "460800",
        "monitor_speed": "115200",
        "extra": ""
    },
    "Arduino Uno (ATmega328P)": {
        "env": "uno",
        "platform": "atmelavr",
        "board": "uno",
        "framework": "arduino",
        "upload_speed": "115200",
        "monitor_speed": "9600",
        "extra": ""
    },
    "Arduino Nano (ATmega328P)": {
        "env": "nanoatmega328",
        "platform": "atmelavr",
        "board": "nanoatmega328",
        "framework": "arduino",
        "upload_speed": "115200",
        "monitor_speed": "9600",
        "extra": ""
    },
    "Arduino Mega 2560": {
        "env": "megaatmega2560",
        "platform": "atmelavr",
        "board": "megaatmega2560",
        "framework": "arduino",
        "upload_speed": "115200",
        "monitor_speed": "9600",
        "extra": ""
    },
    "Raspberry Pi Pico (RP2040)": {
        "env": "pico",
        "platform": "raspberrypi",
        "board": "pico",
        "framework": "arduino",
        "upload_speed": "115200",
        "monitor_speed": "115200",
        "extra": ""
    },
    "STM32 BluePill (F103C8)": {
        "env": "bluepill_f103c8",
        "platform": "ststm32",
        "board": "bluepill_f103c8",
        "framework": "arduino",
        "upload_speed": "115200",
        "monitor_speed": "115200",
        "extra": ""
    }
}

# ==============================================================================
# POPULAR MICROCONTROLLER LIBRARIES CATALOG
# ==============================================================================
POPULAR_LIBRARIES = [
    # IoT & Cloud / Networking
    {"name": "bblanchon/ArduinoJson", "category": "IoT & Data", "desc": "Efficient JSON parser & serializer for embedded C++"},
    {"name": "knolleary/PubSubClient", "category": "IoT & Data", "desc": "Standard MQTT 3.1.1 client for IoT connectivity"},
    {"name": "me-no-dev/ESPAsyncWebServer", "category": "IoT & Web", "desc": "High-performance async HTTP & WebSocket webserver for ESP32/ESP8266"},
    {"name": "me-no-dev/AsyncTCP", "category": "IoT & Web", "desc": "Asynchronous TCP library required for ESPAsyncWebServer on ESP32"},
    {"name": "blynkkk/Blynk", "category": "IoT & Data", "desc": "Connects microcontrollers to Blynk IoT cloud smartphone app"},
    {"name": "links2004/WebSockets", "category": "IoT & Web", "desc": "Lightweight WebSockets Server and Client library"},

    # Displays & Graphics
    {"name": "adafruit/Adafruit GFX Library", "category": "Displays", "desc": "Core graphics library with primitive drawing functions for all displays"},
    {"name": "adafruit/Adafruit SSD1306", "category": "Displays", "desc": "Popular driver for monochrome 128x64 and 128x32 I2C/SPI OLEDs"},
    {"name": "bodmer/TFT_eSPI", "category": "Displays", "desc": "Blazing fast SPI TFT driver with DMA support for ESP32/ESP8266"},
    {"name": "olikraus/U8g2", "category": "Displays", "desc": "Universal graphics library for LCDs, OLEDs, and e-paper displays"},
    {"name": "marcoschwartz/LiquidCrystal_I2C", "category": "Displays", "desc": "Standard I2C 16x2 and 20x4 character LCD driver"},

    # Sensors & Peripherals
    {"name": "adafruit/DHT sensor library", "category": "Sensors", "desc": "Temperature and humidity driver for DHT11, DHT22, and AM2302"},
    {"name": "adafruit/Adafruit Unified Sensor", "category": "Sensors", "desc": "Required common sensor abstraction layer for Adafruit sensor drivers"},
    {"name": "adafruit/Adafruit BME280 Library", "category": "Sensors", "desc": "High precision barometric pressure, temperature, and humidity sensor"},
    {"name": "paulstoffregen/OneWire", "category": "Sensors", "desc": "Dallas 1-Wire communication protocol driver"},
    {"name": "milesburton/DallasTemperature", "category": "Sensors", "desc": "DS18B20 digital temperature sensor driver"},
    {"name": "mikalhart/TinyGPSPlus", "category": "Sensors", "desc": "New Generation NMEA GPS parser for microcontroller navigation"},
    {"name": "adafruit/Adafruit MPU6050", "category": "Sensors", "desc": "6-DoF accelerometer and gyroscope sensor driver"},

    # LEDs, Audio & Motors
    {"name": "fastled/FastLED", "category": "LEDs & Audio", "desc": "High-performance addressable RGB LED library (WS2812B, APA102)"},
    {"name": "adafruit/Adafruit NeoPixel", "category": "LEDs & Audio", "desc": "Widely used driver for WS2811, WS2812, and NeoPixel RGB LEDs"},
    {"name": "earlephilhower/ESP8266Audio", "category": "LEDs & Audio", "desc": "I2S MP3, AAC, WAV, and FLAC audio decoding synthesizer"}
]


# ==============================================================================
# ANSI ESCAPE CODE TO HTML COLOR CONVERTER
# ==============================================================================
ANSI_COLOR_MAP = {
    '30': '#7f8c8d', '31': '#ff5252', '32': '#3dd68c', '33': '#ffb74d',
    '34': '#40c4ff', '35': '#e040fb', '36': '#18ffff', '37': '#ffffff',
    '90': '#9e9e9e', '91': '#ff6e6e', '92': '#69f0ae', '93': '#ffd740',
    '94': '#82b1ff', '95': '#ea80fc', '96': '#84ffff', '97': '#ffffff',
}

def ansi_to_html(text: str) -> str:
    escaped = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    pattern = re.compile(r'\x1b\[([0-9;]*)m')
    parts = []
    current_color = None
    bold = False
    last_idx = 0
    for match in pattern.finditer(escaped):
        parts.append(escaped[last_idx:match.start()])
        codes = match.group(1).split(';') if match.group(1) else ['0']
        for code in codes:
            if code in ('0', ''):
                if current_color or bold:
                    parts.append('</span>')
                    current_color = None
                    bold = False
            elif code == '1':
                bold = True
            elif code in ANSI_COLOR_MAP:
                if current_color:
                    parts.append('</span>')
                current_color = ANSI_COLOR_MAP[code]
                style = f"color: {current_color};"
                if bold:
                    style += " font-weight: bold;"
                parts.append(f'<span style="{style}">')
        last_idx = match.end()
    parts.append(escaped[last_idx:])
    if current_color or bold:
        parts.append('</span>')
    return "".join(parts).replace("\n", "<br/>")


# ==============================================================================
# C++ / ARDUINO SYNTAX HIGHLIGHTER
# ==============================================================================
class CppHighlighter(QSyntaxHighlighter):
    def __init__(self, document):
        super().__init__(document)
        self.rules = []

        kw_fmt = QTextCharFormat()
        kw_fmt.setForeground(QColor("#569cd6"))
        kw_fmt.setFontWeight(QFont.Weight.Bold)
        keywords = [
            r"\bvoid\b", r"\bint\b", r"\bchar\b", r"\bbool\b", r"\bfloat\b", r"\bdouble\b",
            r"\buint8_t\b", r"\buint16_t\b", r"\buint32_t\b", r"\buint64_t\b",
            r"\bint8_t\b", r"\bint16_t\b", r"\bint32_t\b", r"\bint64_t\b", r"\bsize_t\b",
            r"\bclass\b", r"\bstruct\b", r"\benum\b", r"\bunion\b", r"\bpublic\b",
            r"\bprivate\b", r"\bprotected\b", r"\bvirtual\b", r"\boverride\b",
            r"\bstatic\b", r"\bconst\b", r"\bconstexpr\b", r"\bvolatile\b",
            r"\breturn\b", r"\bif\b", r"\belse\b", r"\bwhile\b", r"\bfor\b",
            r"\bdo\b", r"\bswitch\b", r"\bcase\b", r"\bbreak\b", r"\bcontinue\b",
            r"\bdefault\b", r"\bnew\b", r"\bdelete\b", r"\bnamespace\b", r"\busing\b",
            r"\btemplate\b", r"\btypename\b", r"\bauto\b", r"\btrue\b", r"\bfalse\b",
            r"\bnullptr\b", r"\bNULL\b"
        ]
        for kw in keywords:
            self.rules.append((QRegularExpression(kw), kw_fmt))

        ard_fmt = QTextCharFormat()
        ard_fmt.setForeground(QColor("#4ec9b0"))
        ard_tokens = [
            r"\bsetup\b", r"\bloop\b", r"\bpinMode\b", r"\bdigitalWrite\b", r"\bdigitalRead\b",
            r"\banalogRead\b", r"\banalogWrite\b", r"\bdelay\b", r"\bdelayMicroseconds\b",
            r"\bmillis\b", r"\bmicros\b", r"\bSerial\b", r"\bSerial1\b", r"\bSerial2\b",
            r"\bHIGH\b", r"\bLOW\b", r"\bINPUT\b", r"\bOUTPUT\b", r"\bINPUT_PULLUP\b",
            r"\bString\b", r"\bIPAddress\b", r"\bTaskHandle_t\b", r"\bxTaskCreate\b",
            r"\bvTaskDelay\b", r"\bportTICK_PERIOD_MS\b"
        ]
        for token in ard_tokens:
            self.rules.append((QRegularExpression(token), ard_fmt))

        prep_fmt = QTextCharFormat()
        prep_fmt.setForeground(QColor("#c586c0"))
        self.rules.append((QRegularExpression(r"#[a-zA-Z_]+"), prep_fmt))

        str_fmt = QTextCharFormat()
        str_fmt.setForeground(QColor("#ce9178"))
        self.rules.append((QRegularExpression(r'"[^"\\]*(\\.[^"\\]*)*"'), str_fmt))
        self.rules.append((QRegularExpression(r"'[^'\\]*(\\.[^'\\]*)*'"), str_fmt))

        num_fmt = QTextCharFormat()
        num_fmt.setForeground(QColor("#b5cea8"))
        self.rules.append((QRegularExpression(r"\b0x[0-9a-fA-F]+\b|\b\d+\b"), num_fmt))

        self.comment_fmt = QTextCharFormat()
        self.comment_fmt.setForeground(QColor("#6a9955"))
        self.comment_fmt.setFontItalic(True)
        self.rules.append((QRegularExpression(r"//[^\n]*"), self.comment_fmt))

        self.comment_start = QRegularExpression(r"/\*")
        self.comment_end = QRegularExpression(r"\*/")

    def highlightBlock(self, text):
        for pattern, fmt in self.rules:
            match_iter = pattern.globalMatch(text)
            while match_iter.hasNext():
                match = match_iter.next()
                self.setFormat(match.capturedStart(), match.capturedLength(), fmt)

        self.setCurrentBlockState(0)
        start_index = 0
        if self.previousBlockState() != 1:
            match = self.comment_start.match(text)
            start_index = match.capturedStart() if match.hasMatch() else -1

        while start_index >= 0:
            match = self.comment_end.match(text, start_index)
            end_index = match.capturedStart() if match.hasMatch() else -1
            comment_len = 0
            if end_index == -1:
                self.setCurrentBlockState(1)
                comment_len = len(text) - start_index
            else:
                comment_len = end_index - start_index + match.capturedLength()
            self.setFormat(start_index, comment_len, self.comment_fmt)
            match = self.comment_start.match(text, start_index + comment_len)
            start_index = match.capturedStart() if match.hasMatch() else -1


# ==============================================================================
# LINE NUMBER GUTTER
# ==============================================================================
class LineNumberArea(QWidget):
    def __init__(self, editor):
        super().__init__(editor)
        self.editor = editor

    def sizeHint(self):
        return QSize(self.editor.line_number_area_width(), 0)

    def paintEvent(self, event):
        self.editor.lineNumberAreaPaintEvent(event)


# ==============================================================================
# MULTI-FEATURE CODE EDITOR
# ==============================================================================
class CodeEditor(QPlainTextEdit):
    def __init__(self, file_path=None, parent=None):
        super().__init__(parent)
        self.file_path = file_path
        self.line_number_area = LineNumberArea(self)

        font = QFont("Consolas", 11)
        font.setStyleHint(QFont.StyleHint.Monospace)
        self.setFont(font)
        self.setTabStopDistance(self.fontMetrics().horizontalAdvance(' ') * 4)
        self.setLineWrapMode(QPlainTextEdit.LineWrapMode.NoWrap)

        self.highlighter = CppHighlighter(self.document())

        self.blockCountChanged.connect(self.update_line_number_area_width)
        self.updateRequest.connect(self.update_line_number_area)
        self.cursorPositionChanged.connect(self.highlight_current_line)

        self.update_line_number_area_width(0)
        self.highlight_current_line()

        self.setStyleSheet("""
            QPlainTextEdit {
                background-color: #1a1a24;
                color: #d4d4d4;
                border: none;
                selection-background-color: #264f78;
                selection-color: #ffffff;
            }
        """)

    def line_number_area_width(self):
        digits = len(str(max(1, self.blockCount())))
        return 14 + self.fontMetrics().horizontalAdvance('9') * digits

    def update_line_number_area_width(self, _):
        self.setViewportMargins(self.line_number_area_width(), 0, 0, 0)

    def update_line_number_area(self, rect, dy):
        if dy:
            self.line_number_area.scroll(0, dy)
        else:
            self.line_number_area.update(0, rect.y(), self.line_number_area.width(), rect.height())
        if rect.contains(self.viewport().rect()):
            self.update_line_number_area_width(0)

    def resizeEvent(self, event):
        super().resizeEvent(event)
        cr = self.contentsRect()
        self.line_number_area.setGeometry(QRect(cr.left(), cr.top(), self.line_number_area_width(), cr.height()))

    def highlight_current_line(self):
        extra_selections = []
        if not self.isReadOnly():
            selection = QTextEdit.ExtraSelection()
            line_color = QColor("#222230")
            selection.format.setBackground(line_color)
            selection.format.setProperty(QTextFormat.Property.FullWidthSelection, True)
            selection.cursor = self.textCursor()
            selection.cursor.clearSelection()
            extra_selections.append(selection)
        self.setExtraSelections(extra_selections)

    def lineNumberAreaPaintEvent(self, event):
        painter = QPainter(self.line_number_area)
        painter.fillRect(event.rect(), QColor("#14141c"))

        block = self.firstVisibleBlock()
        block_number = block.blockNumber()
        top = int(self.blockBoundingGeometry(block).translated(self.contentOffset()).top())
        bottom = top + int(self.blockBoundingRect(block).height())

        painter.setFont(self.font())
        while block.isValid() and top <= event.rect().bottom():
            if block.isVisible() and bottom >= event.rect().top():
                number = str(block_number + 1)
                painter.setPen(QColor("#5c5c72"))
                painter.drawText(
                    0, top, self.line_number_area.width() - 8,
                    self.fontMetrics().height(), Qt.AlignmentFlag.AlignRight, number
                )
            block = block.next()
            top = bottom
            bottom = top + int(self.blockBoundingRect(block).height())
            block_number += 1

    def keyPressEvent(self, event):
        if event.key() in (Qt.Key.Key_Return, Qt.Key.Key_Enter):
            cursor = self.textCursor()
            block_text = cursor.block().text()
            indent = ""
            for ch in block_text:
                if ch in (' ', '\t'):
                    indent += ch
                else:
                    break
            stripped = block_text.rstrip()
            if stripped.endswith("{") or stripped.endswith(":"):
                indent += "    "
            super().keyPressEvent(event)
            self.insertPlainText(indent)
            return

        if event.key() == Qt.Key.Key_Tab:
            self.insertPlainText("    ")
            return

        super().keyPressEvent(event)


# ==============================================================================
# INTEGRATED TERMINAL (POWERSHELL / CMD WITH PIO PATH INJECTED)
# ==============================================================================
class IntegratedTerminal(QWidget):
    def __init__(self, workspace_path, parent=None):
        super().__init__(parent)
        self.workspace_path = workspace_path
        self.process = None
        self.history = []
        self.history_idx = -1

        layout = QVBoxLayout(self)
        layout.setContentsMargins(4, 4, 4, 4)
        layout.setSpacing(4)

        chip_bar = QHBoxLayout()
        chip_bar.setSpacing(6)

        lbl = QLabel("Quick Commands:")
        lbl.setStyleSheet("color: #8e8e93; font-size: 11px; font-weight: bold;")
        chip_bar.addWidget(lbl)

        chips = [
            ("⚡ pio run", "pio run"),
            ("➔ pio upload", "pio run -t upload"),
            ("🧹 pio clean", "pio run -t clean"),
            ("🔌 pio devices", "pio device list"),
            ("📦 git status", "git status -s"),
            ("🧹 clear", "cls")
        ]
        for label, cmd_str in chips:
            btn = QPushButton(label)
            btn.setStyleSheet("""
                QPushButton {
                    background-color: #232332; color: #d1d1db; border: 1px solid #36364a;
                    border-radius: 4px; padding: 3px 8px; font-size: 11px;
                }
                QPushButton:hover { background-color: #2e2e42; border-color: #0a84ff; color: #ffffff; }
            """)
            btn.clicked.connect(lambda checked, c=cmd_str: self.run_command(c))
            chip_bar.addWidget(btn)

        chip_bar.addStretch()

        btn_restart = QPushButton("🔄 Restart Shell")
        btn_restart.setStyleSheet("background-color: #232332; color: #ffb74d; border: 1px solid #4a3e2a; border-radius: 4px; padding: 3px 8px; font-size: 11px;")
        btn_restart.clicked.connect(self.restart_shell)
        chip_bar.addWidget(btn_restart)

        btn_clear = QPushButton("Clear")
        btn_clear.setStyleSheet("background-color: #232332; color: #8e8e93; border: 1px solid #36364a; border-radius: 4px; padding: 3px 8px; font-size: 11px;")
        btn_clear.clicked.connect(self.clear_output)
        chip_bar.addWidget(btn_clear)

        layout.addLayout(chip_bar)

        self.output_view = QTextEdit()
        self.output_view.setReadOnly(True)
        terminal_font = QFont("Consolas", 10)
        terminal_font.setStyleHint(QFont.StyleHint.Monospace)
        self.output_view.setFont(terminal_font)
        self.output_view.setStyleSheet("""
            QTextEdit {
                background-color: #0e0e14; color: #e2e2ec;
                border: 1px solid #232330; border-radius: 4px; padding: 6px;
            }
        """)
        layout.addWidget(self.output_view)

        input_box = QHBoxLayout()
        self.prompt_lbl = QLabel("PS >")
        self.prompt_lbl.setStyleSheet("color: #3dd68c; font-family: Consolas; font-weight: bold;")
        input_box.addWidget(self.prompt_lbl)

        self.cmd_input = QLineEdit()
        self.cmd_input.setFont(terminal_font)
        self.cmd_input.setPlaceholderText("Type any command (e.g. pio run, git, python, dir)...")
        self.cmd_input.setStyleSheet("""
            QLineEdit {
                background-color: #14141c; color: #ffffff;
                border: 1px solid #303042; border-radius: 4px; padding: 5px 8px;
            }
            QLineEdit:focus { border-color: #0a84ff; }
        """)
        self.cmd_input.returnPressed.connect(self.handle_input_submit)
        input_box.addWidget(self.cmd_input)

        layout.addLayout(input_box)
        self.cmd_input.installEventFilter(self)

        self.start_shell()

    def set_workspace(self, new_workspace):
        self.workspace_path = new_workspace
        if self.process and self.process.state() == QProcess.ProcessState.Running:
            self.run_command(f'cd "{new_workspace}"')

    def start_shell(self):
        if self.process:
            self.shutdown()

        self.process = QProcess(self)
        self.process.setWorkingDirectory(self.workspace_path)

        env = QProcessEnvironment.systemEnvironment()
        path = env.value("PATH")
        if os.path.exists(PIO_DIR) and PIO_DIR not in path:
            env.insert("PATH", f"{PIO_DIR};{path}")
        self.process.setProcessEnvironment(env)

        self.process.readyReadStandardOutput.connect(self.handle_stdout)
        self.process.readyReadStandardError.connect(self.handle_stderr)

        shell = "powershell.exe"
        args = ["-NoLogo", "-NoExit", "-ExecutionPolicy", "Bypass"]
        self.process.start(shell, args)
        self.output_view.append(f"<span style='color: #64d2ff; font-weight: bold;'>⚡ PlatformIO Terminal initialized in {self.workspace_path}</span><br/>")

    def handle_stdout(self):
        data = self.process.readAllStandardOutput().data().decode("utf-8", errors="replace")
        self.append_text(data)

    def handle_stderr(self):
        data = self.process.readAllStandardError().data().decode("utf-8", errors="replace")
        self.append_text(f"<span style='color: #ff5252;'>{ansi_to_html(data)}</span>")

    def append_text(self, text):
        html = ansi_to_html(text)
        self.output_view.moveCursor(QTextCursor.MoveOperation.End)
        self.output_view.insertHtml(html)
        self.output_view.moveCursor(QTextCursor.MoveOperation.End)

    def run_command(self, cmd_text):
        if not cmd_text:
            return
        if not self.history or self.history[-1] != cmd_text:
            self.history.append(cmd_text)
        self.history_idx = len(self.history)

        self.append_text(f"\n<span style='color: #3dd68c; font-weight: bold;'>&gt; {cmd_text}</span>\n")
        if self.process and self.process.state() == QProcess.ProcessState.Running:
            self.process.write((cmd_text + "\r\n").encode("utf-8"))
        else:
            self.start_shell()
            self.process.write((cmd_text + "\r\n").encode("utf-8"))

    def handle_input_submit(self):
        text = self.cmd_input.text().strip()
        self.cmd_input.clear()
        if text:
            self.run_command(text)

    def clear_output(self):
        self.output_view.clear()

    def restart_shell(self):
        self.clear_output()
        self.start_shell()

    def eventFilter(self, obj, event):
        if obj == self.cmd_input and event.type() == event.Type.KeyPress:
            if event.key() == Qt.Key.Key_Up:
                if self.history and self.history_idx > 0:
                    self.history_idx -= 1
                    self.cmd_input.setText(self.history[self.history_idx])
                return True
            elif event.key() == Qt.Key.Key_Down:
                if self.history and self.history_idx < len(self.history) - 1:
                    self.history_idx += 1
                    self.cmd_input.setText(self.history[self.history_idx])
                else:
                    self.history_idx = len(self.history)
                    self.cmd_input.clear()
                return True
        return super().eventFilter(obj, event)

    def shutdown(self):
        if self.process:
            try:
                self.process.kill()
                self.process.waitForFinished(500)
            except Exception:
                pass
            self.process = None

    def closeEvent(self, event):
        self.shutdown()
        super().closeEvent(event)


# ==============================================================================
# SERIAL WORKER THREAD
# ==============================================================================
class SerialWorker(QThread):
    line_received = pyqtSignal(str, str)
    status_changed = pyqtSignal(bool, str)

    def __init__(self):
        super().__init__()
        self.ser = None
        self.port = None
        self.baud = 115200
        self.running = False
        self.lock = threading.Lock()

    def connect_serial(self, port, baud=115200):
        self.disconnect_serial()
        self.port = port
        self.baud = baud
        try:
            self.ser = serial.Serial(port, baud, timeout=0.1)
            self.running = True
            self.start()
            self.status_changed.emit(True, f"Connected to {port} ({baud} baud)")
            self.line_received.emit(f"🟢 Connected to {port} at {baud} baud.\n", "ok")
            return True, "Connected"
        except Exception as e:
            self.status_changed.emit(False, f"Connection Failed: {e}")
            self.line_received.emit(f"🔴 Port open error: {e}\n", "err")
            return False, str(e)

    def disconnect_serial(self):
        self.running = False
        with self.lock:
            if self.ser and self.ser.is_open:
                try:
                    self.ser.close()
                except Exception:
                    pass
            self.ser = None
        if self.isRunning():
            self.wait(300)
        self.status_changed.emit(False, "Disconnected")

    def send_line(self, text, line_ending="\r\n"):
        with self.lock:
            if not self.ser or not self.ser.is_open:
                return False, "Not connected"
            try:
                payload = (text + line_ending).encode("utf-8")
                self.ser.write(payload)
                self.ser.flush()
                self.line_received.emit(f">>> {text}\n", "sent")
                return True, "Sent"
            except Exception as e:
                self.line_received.emit(f"❌ Send error: {e}\n", "err")
                return False, str(e)

    def pulse_reset(self):
        with self.lock:
            if not self.ser or not self.ser.is_open:
                return False
            try:
                self.line_received.emit("🔄 Pulsing DTR/RTS to restart microcontroller...\n", "warn")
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
                    if "PASS" in text or "READY" in text or "OK" in text or "SUCCESS" in text:
                        msg_type = "ok"
                    elif "FAIL" in text or "ERROR" in text or "Guru Meditation" in text or "rst:0x" in text:
                        msg_type = "err"
                    elif "WARN" in text or "TIMEOUT" in text or "Searching" in text:
                        msg_type = "warn"
                    else:
                        msg_type = "normal"
                    self.line_received.emit(text, msg_type)
                else:
                    time.sleep(0.015)
            except Exception:
                break


# ==============================================================================
# MAIN APPLICATION WINDOW
# ==============================================================================
class MicroIdeWindow(QMainWindow):
    def __init__(self, initial_workspace=None):
        super().__init__()
        self.setWindowTitle("⚡ IoT Micro IDE - Universal Microcontroller Studio")
        self.resize(1280, 800)
        self.setMinimumSize(900, 600)
        self.setAcceptDrops(True)

        self.current_workspace = initial_workspace or DEFAULT_WORKSPACE

        self.serial_worker = SerialWorker()
        self.serial_worker.line_received.connect(self.on_serial_line)
        self.serial_worker.status_changed.connect(self.on_serial_status)

        self.build_process = None
        self.is_building = False
        self.was_serial_connected_before_flash = False
        self.build_start_time = 0

        self.open_editors = {}

        self.init_ui()
        self.apply_theme()
        self.load_platformio_envs()
        if hasattr(self, 'lib_manager_panel'):
            self.refresh_library_views()
        self.refresh_com_ports()

        # Check if workspace has platformio.ini; if not, show one-click environment banner!
        ini_path = os.path.join(self.current_workspace, "platformio.ini")
        if not os.path.exists(ini_path):
            self.env_banner.setVisible(True)
        else:
            self.env_banner.setVisible(False)

        # Open initial files in workspace
        self.open_initial_files()

        # Populate library manager
        if hasattr(self, 'lib_manager_panel'):
            self.refresh_library_views()

        # Periodic port scanner timer (auto detects newly plugged USB boards)
        self.port_timer = QTimer(self)
        self.port_timer.timeout.connect(lambda: self.refresh_com_ports(auto=True))
        self.port_timer.start(3500)

    # -------------------------------------------------------------------------
    # DRAG & DROP SUPPORT FOR .INO, .CPP, OR FOLDERS
    # -------------------------------------------------------------------------
    def dragEnterEvent(self, event):
        if event.mimeData().hasUrls():
            event.acceptProposedAction()

    def dropEvent(self, event):
        urls = event.mimeData().urls()
        if urls:
            path = urls[0].toLocalFile()
            if os.path.isdir(path):
                self.set_workspace(path)
            elif os.path.isfile(path):
                ext = os.path.splitext(path)[1].lower()
                if ext in ('.ino', '.cpp', '.c', '.h', '.hpp', '.ini', '.json', '.md'):
                    parent_dir = os.path.dirname(path)
                    if os.path.normpath(parent_dir) != os.path.normpath(self.current_workspace):
                        self.set_workspace(parent_dir, auto_open_file=path)
                    else:
                        self.open_file(path)

    # -------------------------------------------------------------------------
    # WORKSPACE SWITCHER
    # -------------------------------------------------------------------------
    def set_workspace(self, folder_path, auto_open_file=None):
        folder_path = os.path.normpath(folder_path)
        if not os.path.isdir(folder_path):
            return

        self.current_workspace = folder_path
        self.file_model.setRootPath(folder_path)
        self.file_tree.setRootIndex(self.file_model.index(folder_path))
        self.lbl_workspace.setText(f"📁 {os.path.basename(folder_path)}")
        self.lbl_workspace.setToolTip(folder_path)

        if hasattr(self, 'terminal_tab'):
            self.terminal_tab.set_workspace(folder_path)

        # Check for platformio.ini
        ini_path = os.path.join(folder_path, "platformio.ini")
        if not os.path.exists(ini_path):
            self.env_banner.setVisible(True)
        else:
            self.env_banner.setVisible(False)

        self.load_platformio_envs()
        if hasattr(self, 'lib_manager_panel'):
            self.refresh_library_views()

        if auto_open_file:
            self.open_file(auto_open_file)
        else:
            self.open_initial_files()

    # -------------------------------------------------------------------------
    # 1-CLICK ENVIRONMENT GENERATOR
    # -------------------------------------------------------------------------
    def generate_environment(self, board_key=None, silent=False):
        """Generates a high-performance platformio.ini for the current workspace with 1 click."""
        if not board_key:
            board_key = self.combo_board_presets.currentText()

        preset = BOARD_PRESETS.get(board_key)
        if not preset:
            preset = BOARD_PRESETS["ESP32 Dev Module (WROOM-32)"]

        ini_path = os.path.join(self.current_workspace, "platformio.ini")

        ini_content = f"""; ==============================================================================
; PlatformIO Configuration - Generated by IoT Micro IDE (One-Click Environment)
; Board Target: {board_key}
; ==============================================================================

[platformio]
src_dir = .
default_envs = {preset['env']}

[env:{preset['env']}]
platform = {preset['platform']}
board = {preset['board']}
framework = {preset['framework']}
upload_speed = {preset['upload_speed']}
monitor_speed = {preset['monitor_speed']}
{preset['extra']}
"""
        try:
            with open(ini_path, "w", encoding="utf-8") as f:
                f.write(ini_content)

            self.env_banner.setVisible(False)
            self.load_platformio_envs()
            if hasattr(self, 'lib_manager_panel'):
                self.refresh_library_views()
            self.refresh_file_tree()
            self.open_file(ini_path)

            if not silent:
                QMessageBox.information(
                    self, "Environment Created!",
                    f"✨ One-Click PlatformIO Environment ready for:\n\n{board_key}\n\n"
                    f"Configuration created at:\n{ini_path}\n\n"
                    "You can now click [✓ Verify] or [➔ Upload] directly!"
                )
            return True
        except Exception as e:
            QMessageBox.critical(self, "Environment Error", f"Failed to generate environment:\n{e}")
            return False

    # -------------------------------------------------------------------------
    # UI INITIALIZATION
    # -------------------------------------------------------------------------
    def init_ui(self):
        self.setup_menubar()
        self.setup_toolbar()

        # Main Splitter
        main_splitter = QSplitter(Qt.Orientation.Horizontal)
        self.setCentralWidget(main_splitter)

        # 1. Left Sidebar: Project File Explorer
        sidebar = QWidget()
        sidebar_layout = QVBoxLayout(sidebar)
        sidebar_layout.setContentsMargins(0, 0, 0, 0)
        sidebar_layout.setSpacing(0)

        side_header = QFrame()
        side_header.setStyleSheet("background-color: #171720; border-bottom: 1px solid #282836; padding: 6px;")
        side_head_layout = QHBoxLayout(side_header)
        side_head_layout.setContentsMargins(6, 2, 6, 2)

        self.lbl_workspace = QLabel(f"📁 {os.path.basename(self.current_workspace)}")
        self.lbl_workspace.setStyleSheet("color: #a0a0b2; font-size: 11px; font-weight: bold;")
        self.lbl_workspace.setToolTip(self.current_workspace)
        side_head_layout.addWidget(self.lbl_workspace, 1)

        btn_open_folder = QPushButton("📂")
        btn_open_folder.setToolTip("Open Another Project Folder...")
        btn_open_folder.setFixedSize(22, 22)
        btn_open_folder.setStyleSheet("background: transparent; color: #a0a0b2; border: none;")
        btn_open_folder.clicked.connect(self.action_open_folder)
        side_head_layout.addWidget(btn_open_folder)

        btn_refresh_tree = QPushButton("🔄")
        btn_refresh_tree.setToolTip("Refresh Workspace Tree")
        btn_refresh_tree.setFixedSize(22, 22)
        btn_refresh_tree.setStyleSheet("background: transparent; color: #a0a0b2; border: none;")
        btn_refresh_tree.clicked.connect(self.refresh_file_tree)
        side_head_layout.addWidget(btn_refresh_tree)

        sidebar_layout.addWidget(side_header)

        self.file_model = QFileSystemModel()
        self.file_model.setRootPath(self.current_workspace)
        self.file_tree = QTreeView()
        self.file_tree.setModel(self.file_model)
        self.file_tree.setRootIndex(self.file_model.index(self.current_workspace))
        self.file_tree.setHeaderHidden(True)
        for c in range(1, 4):
            self.file_tree.hideColumn(c)
        self.file_tree.setStyleSheet("""
            QTreeView {
                background-color: #14141c; color: #d1d1dc; border: none;
                font-family: 'Segoe UI', sans-serif; font-size: 12px;
            }
            QTreeView::item:hover { background-color: #212130; }
            QTreeView::item:selected { background-color: #2a2d42; color: #ffffff; }
        """)
        self.file_tree.doubleClicked.connect(self.on_file_tree_double_clicked)
        self.setup_file_tree_context_menu()
        sidebar_layout.addWidget(self.file_tree)

        main_splitter.addWidget(sidebar)

        # 2. Right Splitter
        right_splitter = QSplitter(Qt.Orientation.Vertical)

        # Editor Container
        editor_container = QWidget()
        editor_layout = QVBoxLayout(editor_container)
        editor_layout.setContentsMargins(0, 0, 0, 0)
        editor_layout.setSpacing(0)

        # ONE-CLICK ENVIRONMENT BANNER (Displayed if no platformio.ini is found)
        self.env_banner = QFrame()
        self.env_banner.setVisible(False)
        self.env_banner.setStyleSheet("""
            QFrame {
                background-color: #1f2738;
                border-bottom: 1px solid #2d4263;
                padding: 6px 12px;
            }
        """)
        ban_layout = QHBoxLayout(self.env_banner)
        ban_layout.setContentsMargins(8, 4, 8, 4)
        ban_layout.setSpacing(8)

        lbl_ban = QLabel("⚡ Standalone Sketch detected (No PlatformIO config yet). Ready to configure in 1 click:")
        lbl_ban.setStyleSheet("color: #64d2ff; font-size: 11px; font-weight: bold;")
        ban_layout.addWidget(lbl_ban)

        btn_auto_env = QPushButton("⚡ Auto-Create Environment for Selected Board")
        btn_auto_env.setStyleSheet("""
            QPushButton {
                background-color: #0a84ff; color: #ffffff; font-weight: bold;
                border-radius: 4px; padding: 4px 12px; font-size: 11px;
            }
            QPushButton:hover { background-color: #3da1ff; }
        """)
        btn_auto_env.clicked.connect(lambda: self.generate_environment(silent=False))
        ban_layout.addWidget(btn_auto_env)

        ban_layout.addStretch()

        btn_close_ban = QPushButton("✕")
        btn_close_ban.setFixedSize(20, 20)
        btn_close_ban.setStyleSheet("background: transparent; color: #8e8e93; font-weight: bold; border: none;")
        btn_close_ban.clicked.connect(lambda: self.env_banner.setVisible(False))
        ban_layout.addWidget(btn_close_ban)

        editor_layout.addWidget(self.env_banner)

        # Integrated Search Bar
        self.setup_search_bar(editor_layout)

        self.editor_tabs = QTabWidget()
        self.editor_tabs.setTabsClosable(True)
        self.editor_tabs.setMovable(True)
        self.editor_tabs.tabCloseRequested.connect(self.close_tab)
        self.editor_tabs.currentChanged.connect(self.on_tab_changed)
        editor_layout.addWidget(self.editor_tabs)

        right_splitter.addWidget(editor_container)

        # Bottom Dock
        bottom_dock = QWidget()
        bottom_layout = QVBoxLayout(bottom_dock)
        bottom_layout.setContentsMargins(0, 0, 0, 0)
        bottom_layout.setSpacing(0)

        self.dock_tabs = QTabWidget()
        self.dock_tabs.setTabBarAutoHide(False)

        # Dock Tab 1: Terminal
        self.terminal_tab = IntegratedTerminal(self.current_workspace, self)
        self.dock_tabs.addTab(self.terminal_tab, "💻 Integrated Terminal")

        # Dock Tab 2: Build Output
        self.build_console = QTextEdit()
        self.build_console.setReadOnly(True)
        self.build_console.setFont(QFont("Consolas", 10))
        self.build_console.setStyleSheet("background-color: #0e0e14; color: #dcdcdc; border: none; padding: 6px;")
        self.dock_tabs.addTab(self.build_console, "⚡ Build & Flash Output")

        # Dock Tab 3: Serial Monitor
        serial_panel = self.create_serial_panel()
        self.dock_tabs.addTab(serial_panel, "🔌 Serial Monitor")

        # Dock Tab 4: Diagnostic Tools & Macros
        diag_panel = self.create_diag_panel()
        self.dock_tabs.addTab(diag_panel, "📡 Diagnostic Commands & Macros")

        # Dock Tab 5: Library Manager
        self.lib_manager_panel = self.create_library_panel()
        self.dock_tabs.addTab(self.lib_manager_panel, "📚 Library Manager")

        bottom_layout.addWidget(self.dock_tabs)
        right_splitter.addWidget(bottom_dock)

        main_splitter.setSizes([220, 1060])
        right_splitter.setSizes([500, 300])
        main_splitter.addWidget(right_splitter)

        # Status Bar
        self.status_bar = QStatusBar()
        self.setStatusBar(self.status_bar)
        self.lbl_status_left = QLabel("Ready")
        self.status_bar.addWidget(self.lbl_status_left, 1)

        self.lbl_cursor_pos = QLabel("Ln 1, Col 1")
        self.lbl_cursor_pos.setStyleSheet("color: #8e8e93; font-size: 11px; margin-right: 12px;")
        self.status_bar.addPermanentWidget(self.lbl_cursor_pos)

        self.lbl_build_status = QLabel("Idle")
        self.lbl_build_status.setStyleSheet("color: #3dd68c; font-size: 11px; font-weight: bold; margin-right: 12px;")
        self.status_bar.addPermanentWidget(self.lbl_build_status)

        # Shortcuts
        QShortcut(QKeySequence("Ctrl+B"), self, self.action_build)
        QShortcut(QKeySequence("Ctrl+U"), self, self.action_upload)
        QShortcut(QKeySequence("Ctrl+S"), self, self.action_save_current_file)
        QShortcut(QKeySequence("Ctrl+Shift+S"), self, self.action_save_all)
        QShortcut(QKeySequence("Ctrl+Shift+L"), self, lambda: self.dock_tabs.setCurrentWidget(self.lib_manager_panel))
        QShortcut(QKeySequence("Ctrl+W"), self, lambda: self.close_tab(self.editor_tabs.currentIndex()))
        QShortcut(QKeySequence("Ctrl+F"), self, self.toggle_search_bar)
        QShortcut(QKeySequence("F3"), self, self.find_next)
        QShortcut(QKeySequence("Shift+F3"), self, self.find_prev)
        QShortcut(QKeySequence("Escape"), self, self.hide_search_bar)

    # -------------------------------------------------------------------------
    # TOP MENU BAR
    # -------------------------------------------------------------------------
    def setup_menubar(self):
        menubar = self.menuBar()
        menubar.setStyleSheet("""
            QMenuBar {
                background-color: #171720; color: #d1d1dc;
                border-bottom: 1px solid #282836; padding: 2px 6px; font-size: 12px;
            }
            QMenuBar::item { background: transparent; padding: 4px 10px; border-radius: 4px; }
            QMenuBar::item:selected { background-color: #262636; color: #ffffff; }
            QMenu { background-color: #1a1a24; color: #d1d1dc; border: 1px solid #363648; padding: 4px 0px; font-size: 12px; }
            QMenu::item { padding: 6px 24px; }
            QMenu::item:selected { background-color: #0a84ff; color: #ffffff; }
            QMenu::separator { height: 1px; background: #2e2e3e; margin: 4px 0px; }
        """)

        # File Menu
        file_menu = menubar.addMenu("&File")

        act_new_sketch = file_menu.addAction("New Sketch...")
        act_new_sketch.setShortcut("Ctrl+Shift+N")
        act_new_sketch.triggered.connect(self.action_new_sketch)

        act_new_file = file_menu.addAction("New File in Workspace...")
        act_new_file.setShortcut("Ctrl+N")
        act_new_file.triggered.connect(self.action_new_file)

        file_menu.addSeparator()

        act_open_ino = file_menu.addAction("Open .ino / Sketch File...")
        act_open_ino.setShortcut("Ctrl+O")
        act_open_ino.triggered.connect(self.action_open_ino_file)

        act_open_folder = file_menu.addAction("Open Project Folder...")
        act_open_folder.setShortcut("Ctrl+K")
        act_open_folder.triggered.connect(self.action_open_folder)

        file_menu.addSeparator()

        act_save = file_menu.addAction("Save")
        act_save.setShortcut("Ctrl+S")
        act_save.triggered.connect(self.action_save_current_file)

        act_save_all = file_menu.addAction("Save All")
        act_save_all.setShortcut("Ctrl+Shift+S")
        act_save_all.triggered.connect(self.action_save_all)

        file_menu.addSeparator()

        act_exit = file_menu.addAction("Exit")
        act_exit.setShortcut("Ctrl+Q")
        act_exit.triggered.connect(self.close)

        # Edit Menu
        edit_menu = menubar.addMenu("&Edit")
        act_find = edit_menu.addAction("Find in File...")
        act_find.setShortcut("Ctrl+F")
        act_find.triggered.connect(self.toggle_search_bar)

        act_find_next = edit_menu.addAction("Find Next")
        act_find_next.setShortcut("F3")
        act_find_next.triggered.connect(self.find_next)

        act_find_prev = edit_menu.addAction("Find Previous")
        act_find_prev.setShortcut("Shift+F3")
        act_find_prev.triggered.connect(self.find_prev)

        # Sketch / Build Menu
        sketch_menu = menubar.addMenu("&Build")
        act_build = sketch_menu.addAction("Verify / Compile")
        act_build.setShortcut("Ctrl+B")
        act_build.triggered.connect(self.action_build)

        act_upload = sketch_menu.addAction("Upload / Flash")
        act_upload.setShortcut("Ctrl+U")
        act_upload.triggered.connect(self.action_upload)

        sketch_menu.addSeparator()

        act_create_env = sketch_menu.addAction("⚡ Generate PlatformIO Environment for Current Board")
        act_create_env.triggered.connect(lambda: self.generate_environment(silent=False))

        act_clean = sketch_menu.addAction("Clean Build Cache")
        act_clean.triggered.connect(self.action_clean)

        act_refresh_env = sketch_menu.addAction("Reload Environments")
        act_refresh_env.triggered.connect(self.load_platformio_envs)

        # Tools Menu
        tools_menu = menubar.addMenu("&Tools")
        act_reset = tools_menu.addAction("Hardware Reset ESP32 (DTR/RTS)")
        act_reset.triggered.connect(self.action_reset_esp32)

        act_ports = tools_menu.addAction("Rescan COM Ports")
        act_ports.triggered.connect(lambda: self.refresh_com_ports(auto=False))

        tools_menu.addSeparator()

        act_lib = tools_menu.addAction("📚 Library Manager...")
        act_lib.setShortcut("Ctrl+Shift+L")
        act_lib.triggered.connect(lambda: self.dock_tabs.setCurrentWidget(self.lib_manager_panel))

        act_term = tools_menu.addAction("Integrated Terminal")
        act_term.triggered.connect(lambda: self.dock_tabs.setCurrentIndex(0))

        act_serial = tools_menu.addAction("Serial Monitor")
        act_serial.triggered.connect(lambda: self.dock_tabs.setCurrentIndex(2))

        act_diag = tools_menu.addAction("Hardware Diagnostic Console")
        act_diag.triggered.connect(lambda: self.dock_tabs.setCurrentIndex(3))

        # Help Menu
        help_menu = menubar.addMenu("&Help")
        act_about = help_menu.addAction("About Universal Micro IDE")
        act_about.triggered.connect(self.show_about_dialog)

    # -------------------------------------------------------------------------
    # SEARCH BAR (Ctrl+F)
    # -------------------------------------------------------------------------
    def setup_search_bar(self, parent_layout):
        self.search_bar = QFrame()
        self.search_bar.setVisible(False)
        self.search_bar.setStyleSheet("""
            QFrame {
                background-color: #1a1a26; border-bottom: 1px solid #36364c; padding: 4px;
            }
        """)
        s_layout = QHBoxLayout(self.search_bar)
        s_layout.setContentsMargins(8, 4, 8, 4)
        s_layout.setSpacing(6)

        lbl = QLabel("🔍 Find:")
        lbl.setStyleSheet("color: #8e8e93; font-size: 11px; font-weight: bold;")
        s_layout.addWidget(lbl)

        self.txt_find = QLineEdit()
        self.txt_find.setPlaceholderText("Search in current file...")
        self.txt_find.setStyleSheet("""
            QLineEdit {
                background-color: #14141c; color: #ffffff;
                border: 1px solid #303044; border-radius: 4px;
                padding: 3px 8px; font-size: 11px;
            }
            QLineEdit:focus { border-color: #0a84ff; }
        """)
        self.txt_find.textChanged.connect(self.on_search_text_changed)
        self.txt_find.returnPressed.connect(self.find_next)
        s_layout.addWidget(self.txt_find, 1)

        btn_prev = QPushButton("◀ Prev (Shift+F3)")
        btn_prev.setStyleSheet("background-color: #2c2c3e; color: #d1d1dc; border-radius: 3px; padding: 3px 8px; font-size: 11px;")
        btn_prev.clicked.connect(self.find_prev)
        s_layout.addWidget(btn_prev)

        btn_next = QPushButton("Next ▶ (F3)")
        btn_next.setStyleSheet("background-color: #2c2c3e; color: #d1d1dc; border-radius: 3px; padding: 3px 8px; font-size: 11px;")
        btn_next.clicked.connect(self.find_next)
        s_layout.addWidget(btn_next)

        self.lbl_find_matches = QLabel("")
        self.lbl_find_matches.setStyleSheet("color: #8e8e93; font-size: 11px;")
        s_layout.addWidget(self.lbl_find_matches)

        btn_close = QPushButton("✕")
        btn_close.setFixedSize(20, 20)
        btn_close.setStyleSheet("background: transparent; color: #8e8e93; font-weight: bold; border: none;")
        btn_close.clicked.connect(self.hide_search_bar)
        s_layout.addWidget(btn_close)

        parent_layout.insertWidget(0, self.search_bar)

    def toggle_search_bar(self):
        if self.search_bar.isVisible():
            self.hide_search_bar()
        else:
            self.search_bar.setVisible(True)
            self.txt_find.setFocus()
            self.txt_find.selectAll()

    def hide_search_bar(self):
        self.search_bar.setVisible(False)
        editor = self.editor_tabs.currentWidget()
        if isinstance(editor, CodeEditor):
            editor.setFocus()

    def on_search_text_changed(self, text):
        editor = self.editor_tabs.currentWidget()
        if not isinstance(editor, CodeEditor) or not text:
            self.lbl_find_matches.setText("")
            return
        doc_text = editor.toPlainText()
        count = doc_text.lower().count(text.lower())
        self.lbl_find_matches.setText(f"{count} matches" if count else "No matches")
        if count > 0:
            self.find_next()

    def find_next(self):
        query = self.txt_find.text()
        if not query:
            return
        editor = self.editor_tabs.currentWidget()
        if isinstance(editor, CodeEditor):
            found = editor.find(query)
            if not found:
                editor.moveCursor(QTextCursor.MoveOperation.Start)
                editor.find(query)

    def find_prev(self):
        query = self.txt_find.text()
        if not query:
            return
        editor = self.editor_tabs.currentWidget()
        if isinstance(editor, CodeEditor):
            found = editor.find(query, QTextDocument.FindFlag.FindBackward)
            if not found:
                editor.moveCursor(QTextCursor.MoveOperation.End)
                editor.find(query, QTextDocument.FindFlag.FindBackward)

    # -------------------------------------------------------------------------
    # WORKSPACE FILE TREE CONTEXT MENU
    # -------------------------------------------------------------------------
    def setup_file_tree_context_menu(self):
        self.file_tree.setContextMenuPolicy(Qt.ContextMenuPolicy.CustomContextMenu)
        self.file_tree.customContextMenuRequested.connect(self.on_file_tree_context_menu)

    def on_file_tree_context_menu(self, point):
        index = self.file_tree.indexAt(point)
        target_path = self.file_model.filePath(index) if index.isValid() else self.current_workspace
        is_dir = os.path.isdir(target_path)
        dir_path = target_path if is_dir else os.path.dirname(target_path)

        menu = QMenu(self)
        menu.setStyleSheet("""
            QMenu { background-color: #1a1a24; color: #d1d1dc; border: 1px solid #363648; padding: 4px 0px; font-size: 12px; }
            QMenu::item { padding: 6px 20px; }
            QMenu::item:selected { background-color: #0a84ff; color: #ffffff; }
        """)

        act_new_file = menu.addAction("📄 New File...")
        act_new_folder = menu.addAction("📁 New Folder...")
        menu.addSeparator()

        if index.isValid() and target_path != self.current_workspace:
            act_rename = menu.addAction("✏️ Rename...")
            act_delete = menu.addAction("🗑️ Delete")
            menu.addSeparator()
        else:
            act_rename = None
            act_delete = None

        act_explorer = menu.addAction("📂 Reveal in File Explorer")
        action = menu.exec(self.file_tree.viewport().mapToGlobal(point))

        if action == act_new_file:
            name, ok = QInputDialog.getText(self, "New File", "Enter file name:")
            if ok and name.strip():
                new_file = os.path.join(dir_path, name.strip())
                try:
                    with open(new_file, "w", encoding="utf-8") as f:
                        pass
                    self.open_file(new_file)
                except Exception as e:
                    QMessageBox.critical(self, "Error", f"Failed to create file:\n{e}")

        elif action == act_new_folder:
            name, ok = QInputDialog.getText(self, "New Folder", "Enter folder name:")
            if ok and name.strip():
                new_dir = os.path.join(dir_path, name.strip())
                try:
                    os.makedirs(new_dir, exist_ok=True)
                except Exception as e:
                    QMessageBox.critical(self, "Error", f"Failed to create folder:\n{e}")

        elif act_rename and action == act_rename:
            old_name = os.path.basename(target_path)
            name, ok = QInputDialog.getText(self, "Rename", "Enter new name:", text=old_name)
            if ok and name.strip() and name.strip() != old_name:
                new_path = os.path.join(os.path.dirname(target_path), name.strip())
                try:
                    os.rename(target_path, new_path)
                except Exception as e:
                    QMessageBox.critical(self, "Error", f"Failed to rename:\n{e}")

        elif act_delete and action == act_delete:
            fname = os.path.basename(target_path)
            reply = QMessageBox.question(
                self, "Confirm Delete",
                f"Are you sure you want to delete '{fname}'?",
                QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No
            )
            if reply == QMessageBox.StandardButton.Yes:
                try:
                    if is_dir:
                        shutil.rmtree(target_path)
                    else:
                        os.remove(target_path)
                except Exception as e:
                    QMessageBox.critical(self, "Error", f"Failed to delete:\n{e}")

        elif action == act_explorer:
            try:
                subprocess.Popen(["explorer", "/select,", os.path.normpath(target_path)])
            except Exception:
                pass

    # -------------------------------------------------------------------------
    # NEW SKETCH & FILE ACTIONS
    # -------------------------------------------------------------------------
    def action_new_sketch(self):
        sketch_name, ok = QInputDialog.getText(self, "New Sketch", "Enter new sketch name (e.g. MyProject):")
        if not ok or not sketch_name.strip():
            return
        sketch_name = sketch_name.strip()
        desktop = os.path.expanduser("~/Desktop")
        parent_dir = QFileDialog.getExistingDirectory(self, "Select Parent Folder for Sketch", desktop)
        if not parent_dir:
            return

        sketch_dir = os.path.join(parent_dir, sketch_name)
        os.makedirs(sketch_dir, exist_ok=True)

        ino_path = os.path.join(sketch_dir, f"{sketch_name}.ino")
        with open(ino_path, "w", encoding="utf-8") as f:
            f.write(f"""// ==============================================================================
// Sketch: {sketch_name}
// Generated by IoT Micro IDE
// ==============================================================================

#include <Arduino.h>

void setup() {{
  Serial.begin(115200);
  Serial.println("{sketch_name} started!");
}}

void loop() {{
  // Put your main code here, to run repeatedly:
  delay(1000);
}}
""")

        self.set_workspace(sketch_dir, auto_open_file=ino_path)
        self.generate_environment(silent=True)

    def action_new_file(self):
        name, ok = QInputDialog.getText(self, "New File", "Enter file name (e.g. main.cpp or helper.h):")
        if ok and name.strip():
            file_path = os.path.join(self.current_workspace, name.strip())
            try:
                with open(file_path, "w", encoding="utf-8") as f:
                    pass
                self.open_file(file_path)
            except Exception as e:
                QMessageBox.critical(self, "Error", f"Failed to create file:\n{e}")

    def action_open_ino_file(self):
        path, _ = QFileDialog.getOpenFileName(
            self, "Open .ino / Sketch File", self.current_workspace,
            "Arduino Sketches (*.ino);;C/C++ Source (*.cpp *.c *.h);;All Files (*)"
        )
        if path:
            parent_dir = os.path.dirname(path)
            self.set_workspace(parent_dir, auto_open_file=path)

    def action_open_folder(self):
        folder = QFileDialog.getExistingDirectory(self, "Select Project / Sketch Folder", self.current_workspace)
        if folder:
            self.set_workspace(folder)

    def show_about_dialog(self):
        QMessageBox.about(
            self, "About Universal Micro IDE",
            "<h2>⚡ IoT Micro IDE</h2>"
            "<p><b>Universal Microcontroller Studio & 1-Click Environment Maker</b></p>"
            "<p>A standalone, high-performance desktop IDE for ESP32, ESP8266, Arduino AVR, RP2040, and STM32.</p>"
            "<hr/>"
            "<p>• Works with any standalone <code>.ino</code> file with zero manual setup.<br/>"
            "• 2-second incremental compilation with PlatformIO Core.<br/>"
            "• Smart COM Port Auto-Release eliminates flashing conflicts.<br/>"
            "• Integrated interactive terminal and serial monitor.</p>"
        )

    # -------------------------------------------------------------------------
    # TOP TOOLBAR & 1-CLICK BOARD SELECTOR
    # -------------------------------------------------------------------------
    def setup_toolbar(self):
        tb = QToolBar("Main Controls")
        tb.setMovable(False)
        tb.setIconSize(QSize(18, 18))
        self.addToolBar(tb)

        lbl_brand = QLabel(" ⚡ Micro IDE ")
        lbl_brand.setStyleSheet("font-size: 13px; font-weight: 900; color: #0a84ff; padding-right: 8px;")
        tb.addWidget(lbl_brand)

        # Verify / Compile Button
        self.btn_build = QPushButton(" ✓ Verify ")
        self.btn_build.setToolTip("Compile Firmware (Ctrl+B)")
        self.btn_build.setStyleSheet("""
            QPushButton {
                background-color: #1f6feb; color: #ffffff; font-weight: bold;
                border-radius: 4px; padding: 5px 12px; margin-right: 4px;
            }
            QPushButton:hover { background-color: #388bfd; }
        """)
        self.btn_build.clicked.connect(self.action_build)
        tb.addWidget(self.btn_build)

        # Upload / Flash Button
        self.btn_upload = QPushButton(" ➔ Upload ")
        self.btn_upload.setToolTip("Upload to Controller (Ctrl+U)")
        self.btn_upload.setStyleSheet("""
            QPushButton {
                background-color: #238636; color: #ffffff; font-weight: bold;
                border-radius: 4px; padding: 5px 12px; margin-right: 8px;
            }
            QPushButton:hover { background-color: #2ea043; }
        """)
        self.btn_upload.clicked.connect(self.action_upload)
        tb.addWidget(self.btn_upload)

        tb.addSeparator()

        # Board Presets Dropdown (Universal 1-Click Environment Selector)
        tb.addWidget(QLabel(" Board: "))
        self.combo_board_presets = QComboBox()
        self.combo_board_presets.setMinimumWidth(190)
        self.combo_board_presets.addItems(list(BOARD_PRESETS.keys()))
        self.combo_board_presets.setStyleSheet("""
            QComboBox {
                background-color: #222230; color: #ffffff;
                border: 1px solid #38384c; border-radius: 4px; padding: 4px 8px; font-weight: bold;
            }
        """)
        self.combo_board_presets.currentIndexChanged.connect(self.on_board_preset_changed)
        tb.addWidget(self.combo_board_presets)

        # One-Click Setup Environment Button
        btn_setup_env = QPushButton(" ⚡ Setup Env ")
        btn_setup_env.setToolTip("Generate/Update platformio.ini for selected board in 1 click")
        btn_setup_env.setStyleSheet("""
            QPushButton {
                background-color: #2c2c3e; color: #64d2ff; font-weight: bold;
                border: 1px solid #3d4d6e; border-radius: 4px; padding: 4px 10px; margin-right: 8px;
            }
            QPushButton:hover { background-color: #0a84ff; color: #fff; }
        """)
        btn_setup_env.clicked.connect(lambda: self.generate_environment(silent=False))
        tb.addWidget(btn_setup_env)

        # Library Manager Button
        btn_libs = QPushButton(" 📚 Libraries ")
        btn_libs.setToolTip("Open Library Manager (Ctrl+Shift+L)")
        btn_libs.setStyleSheet("""
            QPushButton {
                background-color: #2c2c3e; color: #a371f7; font-weight: bold;
                border: 1px solid #4a3e6e; border-radius: 4px; padding: 4px 10px; margin-right: 8px;
            }
            QPushButton:hover { background-color: #8957e5; color: #fff; }
        """)
        btn_libs.clicked.connect(lambda: self.dock_tabs.setCurrentWidget(self.lib_manager_panel))
        tb.addWidget(btn_libs)

        tb.addSeparator()

        # Target Environment Selector (from platformio.ini)
        tb.addWidget(QLabel(" Env: "))
        self.combo_env = QComboBox()
        self.combo_env.setMinimumWidth(120)
        self.combo_env.setStyleSheet("""
            QComboBox {
                background-color: #222230; color: #ffffff;
                border: 1px solid #38384c; border-radius: 4px; padding: 4px 8px;
            }
        """)
        tb.addWidget(self.combo_env)

        tb.addSeparator()

        # COM Port Selector & Refresh
        tb.addWidget(QLabel(" Port: "))
        self.combo_ports = QComboBox()
        self.combo_ports.setMinimumWidth(160)
        self.combo_ports.setStyleSheet("""
            QComboBox {
                background-color: #222230; color: #ffffff;
                border: 1px solid #38384c; border-radius: 4px; padding: 4px 8px;
            }
        """)
        tb.addWidget(self.combo_ports)

        btn_refresh_ports = QPushButton("🔄")
        btn_refresh_ports.setToolTip("Rescan Serial Ports")
        btn_refresh_ports.setFixedSize(26, 26)
        btn_refresh_ports.setStyleSheet("background-color: #2c2c3a; color: #ffffff; border-radius: 4px; font-weight: bold;")
        btn_refresh_ports.clicked.connect(lambda: self.refresh_com_ports(auto=False))
        tb.addWidget(btn_refresh_ports)

        # Serial Connect Button
        self.btn_serial_toggle = QPushButton(" 🔌 Connect ")
        self.btn_serial_toggle.setToolTip("Connect/Disconnect Serial Monitor")
        self.btn_serial_toggle.setStyleSheet("""
            QPushButton {
                background-color: #2c2c3a; color: #3dd68c; font-weight: bold;
                border: 1px solid #38384c; border-radius: 4px; padding: 4px 10px; margin-left: 6px;
            }
            QPushButton:hover { background-color: #3dd68c; color: #000; }
        """)
        self.btn_serial_toggle.clicked.connect(self.toggle_serial_connection)
        tb.addWidget(self.btn_serial_toggle)

        # Hardware Reset Button
        btn_hw_reset = QPushButton(" 🔄 Reset MCU ")
        btn_hw_reset.setToolTip("Pulse DTR/RTS to restart microcontroller")
        btn_hw_reset.setStyleSheet("""
            QPushButton {
                background-color: #2c2c3a; color: #ffb74d;
                border: 1px solid #4a3e2a; border-radius: 4px; padding: 4px 10px; margin-left: 6px;
            }
            QPushButton:hover { background-color: #ffb74d; color: #000; }
        """)
        btn_hw_reset.clicked.connect(self.action_reset_esp32)
        tb.addWidget(btn_hw_reset)

        tb.addSeparator()

        btn_save = QPushButton(" 💾 Save ")
        btn_save.setToolTip("Save Current File (Ctrl+S)")
        btn_save.setStyleSheet("""
            QPushButton {
                background-color: #2c2c3a; color: #d1d1dc;
                border-radius: 4px; padding: 4px 10px; margin-left: 6px;
            }
            QPushButton:hover { background-color: #38384a; color: #fff; }
        """)
        btn_save.clicked.connect(self.action_save_current_file)
        tb.addWidget(btn_save)

    def on_board_preset_changed(self, idx):
        board_name = self.combo_board_presets.currentText()
        preset = BOARD_PRESETS.get(board_name)
        if preset:
            for i in range(self.combo_env.count()):
                if self.combo_env.itemText(i) == preset['env']:
                    self.combo_env.setCurrentIndex(i)
                    break

    # -------------------------------------------------------------------------
    # SERIAL MONITOR TAB
    # -------------------------------------------------------------------------
    def create_serial_panel(self):
        panel = QWidget()
        layout = QVBoxLayout(panel)
        layout.setContentsMargins(6, 6, 6, 6)
        layout.setSpacing(6)

        ctrl_bar = QHBoxLayout()
        ctrl_bar.setSpacing(8)

        ctrl_bar.addWidget(QLabel("Baud Rate:"))
        self.combo_baud = QComboBox()
        self.combo_baud.addItems(["115200", "921600", "460800", "230400", "74880", "57600", "9600"])
        self.combo_baud.setStyleSheet("background-color: #222230; color: #ffffff; padding: 2px 6px; border-radius: 4px;")
        ctrl_bar.addWidget(self.combo_baud)

        self.chk_autoscroll = QCheckBox("Autoscroll")
        self.chk_autoscroll.setChecked(True)
        self.chk_autoscroll.setStyleSheet("color: #d1d1dc;")
        ctrl_bar.addWidget(self.chk_autoscroll)

        self.chk_timestamp = QCheckBox("Timestamp")
        self.chk_timestamp.setChecked(True)
        self.chk_timestamp.setStyleSheet("color: #d1d1dc;")
        ctrl_bar.addWidget(self.chk_timestamp)

        ctrl_bar.addStretch()

        btn_clear_serial = QPushButton("Clear")
        btn_clear_serial.setStyleSheet("background-color: #232332; color: #8e8e93; border: 1px solid #36364a; border-radius: 4px; padding: 3px 8px; font-size: 11px;")
        btn_clear_serial.clicked.connect(lambda: self.serial_console.clear())
        ctrl_bar.addWidget(btn_clear_serial)

        btn_export_log = QPushButton("Export Log")
        btn_export_log.setStyleSheet("background-color: #232332; color: #8e8e93; border: 1px solid #36364a; border-radius: 4px; padding: 3px 8px; font-size: 11px;")
        btn_export_log.clicked.connect(self.export_serial_log)
        ctrl_bar.addWidget(btn_export_log)

        layout.addLayout(ctrl_bar)

        self.serial_console = QTextEdit()
        self.serial_console.setReadOnly(True)
        self.serial_console.setFont(QFont("Consolas", 10))
        self.serial_console.setStyleSheet("""
            QTextEdit {
                background-color: #0e0e14; color: #e2e2ec;
                border: 1px solid #232330; border-radius: 4px; padding: 6px;
            }
        """)
        layout.addWidget(self.serial_console)

        send_bar = QHBoxLayout()
        send_bar.setSpacing(6)

        self.txt_serial_send = QLineEdit()
        self.txt_serial_send.setFont(QFont("Consolas", 10))
        self.txt_serial_send.setPlaceholderText("Send serial data (e.g. AT, help, status)...")
        self.txt_serial_send.setStyleSheet("""
            QLineEdit {
                background-color: #14141c; color: #ffffff;
                border: 1px solid #303042; border-radius: 4px; padding: 5px 8px;
            }
            QLineEdit:focus { border-color: #0a84ff; }
        """)
        self.txt_serial_send.returnPressed.connect(self.send_serial_line)
        send_bar.addWidget(self.txt_serial_send)

        self.combo_line_ending = QComboBox()
        self.combo_line_ending.addItems(["Both NL & CR (\\r\\n)", "NL (\\n)", "CR (\\r)", "No Ending"])
        self.combo_line_ending.setStyleSheet("background-color: #222230; color: #ffffff; padding: 3px 6px; border-radius: 4px;")
        send_bar.addWidget(self.combo_line_ending)

        btn_send = QPushButton(" Send ")
        btn_send.setStyleSheet("""
            QPushButton {
                background-color: #0a84ff; color: #ffffff; font-weight: bold;
                border-radius: 4px; padding: 5px 14px;
            }
            QPushButton:hover { background-color: #3da1ff; }
        """)
        btn_send.clicked.connect(self.send_serial_line)
        send_bar.addWidget(btn_send)

        layout.addLayout(send_bar)
        return panel

    # -------------------------------------------------------------------------
    # HARDWARE DIAGNOSTIC COMMANDS & MACROS TAB
    # -------------------------------------------------------------------------
    def create_diag_panel(self):
        panel = QWidget()
        layout = QVBoxLayout(panel)
        layout.setContentsMargins(10, 10, 10, 10)
        layout.setSpacing(10)

        lbl = QLabel("📡 Microcontroller & Modem Diagnostic Quick Actions")
        lbl.setStyleSheet("color: #64d2ff; font-weight: bold; font-size: 13px;")
        layout.addWidget(lbl)

        grid1 = QHBoxLayout()
        grid1.setSpacing(8)

        cell_actions = [
            ("📶 Signal Quality (AT+CSQ)", "AT+CSQ"),
            ("💳 Check SIM (AT+CPIN?)", "AT+CPIN?"),
            ("🌐 Network Reg (AT+CREG?)", "AT+CREG?"),
            ("🏢 Operator (AT+COPS?)", "AT+COPS?"),
            ("🚀 Data Attach (AT+CGATT?)", "AT+CGATT?"),
            ("⚡ Ping Test (AT)", "AT"),
        ]
        for name, cmd_str in cell_actions:
            btn = QPushButton(name)
            btn.setStyleSheet("""
                QPushButton {
                    background-color: #1e2433; color: #64d2ff; border: 1px solid #2d3b55;
                    border-radius: 5px; padding: 6px 10px; font-size: 11px; font-weight: bold;
                }
                QPushButton:hover { background-color: #0a84ff; color: #fff; }
            """)
            btn.clicked.connect(lambda checked, c=cmd_str: self.send_diag_cmd(c))
            grid1.addWidget(btn)
        grid1.addStretch()
        layout.addLayout(grid1)

        grid2 = QHBoxLayout()
        grid2.setSpacing(8)

        audio_actions = [
            ("🔊 Play Audio Chime", "play"),
            ("📢 1kHz Audio Beep", "beep"),
            ("🔊 Volume 90%", "vol 90"),
            ("🔉 Volume 50%", "vol 50"),
            ("🔇 Pop-Free Mute", "mute"),
            ("🔈 Unmute Amp", "unmute"),
            ("🧪 Diagnostic Test Suite", "test"),
            ("⚡ 4G Speed Benchmark", "speed"),
        ]
        for name, cmd_str in audio_actions:
            btn = QPushButton(name)
            btn.setStyleSheet("""
                QPushButton {
                    background-color: #222920; color: #3dd68c; border: 1px solid #2f4530;
                    border-radius: 5px; padding: 6px 10px; font-size: 11px; font-weight: bold;
                }
                QPushButton:hover { background-color: #3dd68c; color: #000; }
            """)
            btn.clicked.connect(lambda checked, c=cmd_str: self.send_diag_cmd(c))
            grid2.addWidget(btn)
        grid2.addStretch()
        layout.addLayout(grid2)

        info_box = QLabel(
            "💡 Commands are transmitted directly over the active Serial connection at the selected baud rate.\n"
            "Live microcontroller output streams into the Serial Monitor tab automatically."
        )
        info_box.setStyleSheet("color: #8e8e93; font-size: 11px; padding: 8px; background: #14141c; border-radius: 4px;")
        layout.addWidget(info_box)

        layout.addStretch()
        return panel

    def send_diag_cmd(self, cmd):
        if not self.serial_worker.ser or not self.serial_worker.ser.is_open:
            port = self.get_selected_port()
            if port:
                self.serial_worker.connect_serial(port, int(self.combo_baud.currentText()))
            else:
                QMessageBox.warning(self, "Not Connected", "Please select and connect a COM port first!")
                return
        self.serial_worker.send_line(cmd)
        self.dock_tabs.setCurrentIndex(2)

    # -------------------------------------------------------------------------
    # 📚 LIBRARY MANAGER
    # -------------------------------------------------------------------------
    def create_library_panel(self):
        panel = QWidget()
        main_layout = QVBoxLayout(panel)
        main_layout.setContentsMargins(8, 8, 8, 8)
        main_layout.setSpacing(6)

        # Top Control & Action Bar
        top_bar = QHBoxLayout()
        top_bar.setSpacing(6)

        lbl = QLabel("📚 Library Manager:")
        lbl.setStyleSheet("color: #a371f7; font-weight: bold; font-size: 12px;")
        top_bar.addWidget(lbl)

        self.txt_lib_search = QLineEdit()
        self.txt_lib_search.setPlaceholderText("Search catalog or enter library name / Git URL / ID (e.g. ArduinoJson, DHT)...")
        self.txt_lib_search.setStyleSheet("""
            QLineEdit {
                background-color: #14141c; color: #ffffff;
                border: 1px solid #303042; border-radius: 4px; padding: 4px 8px; font-size: 11px;
            }
            QLineEdit:focus { border-color: #a371f7; }
        """)
        self.txt_lib_search.textChanged.connect(self.on_lib_search_changed)
        self.txt_lib_search.returnPressed.connect(self.action_install_search_input)
        top_bar.addWidget(self.txt_lib_search, 1)

        btn_install_input = QPushButton(" ➕ Install ")
        btn_install_input.setToolTip("Install specified library into project")
        btn_install_input.setStyleSheet("""
            QPushButton {
                background-color: #8957e5; color: #ffffff; font-weight: bold;
                border-radius: 4px; padding: 4px 12px; font-size: 11px;
            }
            QPushButton:hover { background-color: #a371f7; }
        """)
        btn_install_input.clicked.connect(self.action_install_search_input)
        top_bar.addWidget(btn_install_input)

        btn_add_zip = QPushButton(" 📁 Add ZIP Library... ")
        btn_add_zip.setToolTip("Extract a local .zip library into project lib/ folder")
        btn_add_zip.setStyleSheet("""
            QPushButton {
                background-color: #232332; color: #d1d1dc; border: 1px solid #36364a;
                border-radius: 4px; padding: 4px 10px; font-size: 11px;
            }
            QPushButton:hover { background-color: #2e2e42; color: #ffffff; border-color: #a371f7; }
        """)
        btn_add_zip.clicked.connect(self.action_add_zip_library)
        top_bar.addWidget(btn_add_zip)

        btn_refresh_libs = QPushButton("🔄")
        btn_refresh_libs.setToolTip("Refresh Installed Libraries List")
        btn_refresh_libs.setFixedSize(26, 26)
        btn_refresh_libs.setStyleSheet("background-color: #232332; color: #ffffff; border-radius: 4px;")
        btn_refresh_libs.clicked.connect(self.refresh_library_views)
        top_bar.addWidget(btn_refresh_libs)

        main_layout.addLayout(top_bar)

        # Status / Feedback Banner
        self.lib_status_lbl = QLabel("Ready. Select from the catalog or type a library name to install.")
        self.lib_status_lbl.setStyleSheet("color: #8e8e93; font-size: 11px; padding: 2px 4px;")
        main_layout.addWidget(self.lib_status_lbl)

        # Splitter: Left = Installed in Project (340px), Right = Popular Catalog
        lib_splitter = QSplitter(Qt.Orientation.Horizontal)

        # Left Container: Installed Libraries
        left_box = QWidget()
        left_layout = QVBoxLayout(left_box)
        left_layout.setContentsMargins(0, 0, 0, 0)
        left_layout.setSpacing(4)

        lbl_installed_title = QLabel("📦 Installed in Current Project")
        lbl_installed_title.setStyleSheet("color: #64d2ff; font-weight: bold; font-size: 11px; padding: 2px 4px;")
        left_layout.addWidget(lbl_installed_title)

        self.installed_scroll = QScrollArea()
        self.installed_scroll.setWidgetResizable(True)
        self.installed_scroll.setStyleSheet("QScrollArea { border: 1px solid #282836; background-color: #121218; border-radius: 4px; }")
        self.installed_container = QWidget()
        self.installed_container.setStyleSheet("background-color: #121218;")
        self.installed_list_layout = QVBoxLayout(self.installed_container)
        self.installed_list_layout.setContentsMargins(4, 4, 4, 4)
        self.installed_list_layout.setSpacing(4)
        self.installed_list_layout.addStretch()
        self.installed_scroll.setWidget(self.installed_container)
        left_layout.addWidget(self.installed_scroll)

        lib_splitter.addWidget(left_box)

        # Right Container: Popular Catalog
        right_box = QWidget()
        right_layout = QVBoxLayout(right_box)
        right_layout.setContentsMargins(0, 0, 0, 0)
        right_layout.setSpacing(4)

        # Category Filter Row
        cat_bar = QHBoxLayout()
        cat_bar.setSpacing(6)

        lbl_cat = QLabel("🌟 Popular Catalog:")
        lbl_cat.setStyleSheet("color: #3dd68c; font-weight: bold; font-size: 11px; padding: 2px 4px;")
        cat_bar.addWidget(lbl_cat)

        self.current_cat_filter = "All"
        self.cat_buttons = []
        categories = ["All", "IoT & Data", "IoT & Web", "Displays", "Sensors", "LEDs & Audio"]
        for cat in categories:
            btn_cat = QPushButton(cat)
            btn_cat.setCheckable(True)
            if cat == "All":
                btn_cat.setChecked(True)
            btn_cat.setStyleSheet("""
                QPushButton {
                    background-color: #1e1e28; color: #a0a0b2; border: 1px solid #2e2e3e;
                    border-radius: 3px; padding: 2px 8px; font-size: 10px; font-weight: bold;
                }
                QPushButton:checked {
                    background-color: #2a2d42; color: #64d2ff; border-color: #0a84ff;
                }
                QPushButton:hover { color: #ffffff; }
            """)
            btn_cat.clicked.connect(lambda checked, c=cat: self.on_category_filter_clicked(c))
            cat_bar.addWidget(btn_cat)
            self.cat_buttons.append((cat, btn_cat))

        cat_bar.addStretch()
        right_layout.addLayout(cat_bar)

        self.catalog_scroll = QScrollArea()
        self.catalog_scroll.setWidgetResizable(True)
        self.catalog_scroll.setStyleSheet("QScrollArea { border: 1px solid #282836; background-color: #121218; border-radius: 4px; }")
        self.catalog_container = QWidget()
        self.catalog_container.setStyleSheet("background-color: #121218;")
        self.catalog_list_layout = QVBoxLayout(self.catalog_container)
        self.catalog_list_layout.setContentsMargins(4, 4, 4, 4)
        self.catalog_list_layout.setSpacing(4)
        self.catalog_list_layout.addStretch()
        self.catalog_scroll.setWidget(self.catalog_container)
        right_layout.addWidget(self.catalog_scroll)

        lib_splitter.addWidget(right_box)
        lib_splitter.setSizes([340, 720])

        main_layout.addWidget(lib_splitter)
        return panel

    def on_lib_search_changed(self, text):
        self.refresh_library_views()

    def on_category_filter_clicked(self, category):
        self.current_cat_filter = category
        for cat_name, btn in self.cat_buttons:
            btn.setChecked(cat_name == category)
        self.refresh_library_views()

    def action_install_search_input(self):
        text = self.txt_lib_search.text().strip()
        if not text:
            name, ok = QInputDialog.getText(self, "Install Library", "Enter Library Name, ID, or Git URL:")
            if ok and name.strip():
                text = name.strip()
            else:
                return
        self.install_library(text)

    def action_add_zip_library(self):
        file_path, _ = QFileDialog.getOpenFileName(
            self, "Select Library ZIP File", self.current_workspace,
            "ZIP Files (*.zip);;All Files (*)"
        )
        if not file_path:
            return

        lib_dir = os.path.join(self.current_workspace, "lib")
        os.makedirs(lib_dir, exist_ok=True)

        base_name = os.path.splitext(os.path.basename(file_path))[0]
        clean_name = re.sub(r"-(master|main)$", "", base_name)
        target_dir = os.path.join(lib_dir, clean_name)

        try:
            with zipfile.ZipFile(file_path, 'r') as zip_ref:
                zip_ref.extractall(target_dir)

            entries = os.listdir(target_dir)
            if len(entries) == 1 and os.path.isdir(os.path.join(target_dir, entries[0])):
                nested = os.path.join(target_dir, entries[0])
                for item in os.listdir(nested):
                    shutil.move(os.path.join(nested, item), target_dir)
                os.rmdir(nested)

            QMessageBox.information(self, "Library Added!", f"ZIP library extracted to:\n{target_dir}\n\nReady to use in your code!")
            self.refresh_library_views()
            self.refresh_file_tree()
        except Exception as e:
            QMessageBox.critical(self, "Extraction Error", f"Failed to extract ZIP library:\n{e}")

    def get_installed_libraries(self):
        installed = []
        ini_path = os.path.join(self.current_workspace, "platformio.ini")
        if os.path.exists(ini_path):
            try:
                with open(ini_path, "r", encoding="utf-8") as f:
                    lines = f.readlines()
                in_deps = False
                for line in lines:
                    stripped = line.strip()
                    if stripped.startswith("lib_deps"):
                        in_deps = True
                        val = stripped.split("=", 1)[1].strip()
                        if val and not any(x["name"] == val for x in installed):
                            installed.append({"name": val, "source": "platformio.ini"})
                        continue
                    elif in_deps:
                        if stripped.startswith("[") or (not line.startswith(" ") and not line.startswith("\t") and "=" in line):
                            in_deps = False
                        elif (line.startswith(" ") or line.startswith("\t")) and stripped and not stripped.startswith(";") and not stripped.startswith("#"):
                            if not any(x["name"] == stripped for x in installed):
                                installed.append({"name": stripped, "source": "platformio.ini"})
            except Exception:
                pass

        local_lib = os.path.join(self.current_workspace, "lib")
        if os.path.isdir(local_lib):
            for d in os.listdir(local_lib):
                full_d = os.path.join(local_lib, d)
                if os.path.isdir(full_d) and not d.startswith("."):
                    installed.append({"name": d, "source": "lib/ folder"})

        return installed

    def refresh_library_views(self):
        if not hasattr(self, 'installed_list_layout') or not hasattr(self, 'catalog_list_layout'):
            return

        installed = self.get_installed_libraries()
        installed_names = [x["name"].lower() for x in installed]

        # 1. Populate Installed List
        while self.installed_list_layout.count() > 1:
            item = self.installed_list_layout.takeAt(0)
            if item.widget():
                item.widget().deleteLater()

        if not installed:
            lbl_empty = QLabel("No external libraries installed in this project yet.\nInstall from the catalog or type a name above.")
            lbl_empty.setStyleSheet("color: #6c7086; font-size: 11px; padding: 12px; font-style: italic;")
            lbl_empty.setAlignment(Qt.AlignmentFlag.AlignCenter)
            self.installed_list_layout.insertWidget(0, lbl_empty)
        else:
            for item in installed:
                card = QFrame()
                card.setStyleSheet("""
                    QFrame {
                        background-color: #1a1a24; border: 1px solid #2d2d3e;
                        border-radius: 4px; padding: 4px 6px;
                    }
                    QFrame:hover { border-color: #3d3d52; }
                """)
                c_layout = QHBoxLayout(card)
                c_layout.setContentsMargins(6, 4, 6, 4)
                c_layout.setSpacing(6)

                v_info = QVBoxLayout()
                v_info.setSpacing(1)
                lbl_name = QLabel(f"📦 {item['name']}")
                lbl_name.setStyleSheet("color: #ffffff; font-weight: bold; font-size: 11px;")
                v_info.addWidget(lbl_name)

                lbl_src = QLabel(f"Source: {item['source']}")
                lbl_src.setStyleSheet("color: #8e8e93; font-size: 9px;")
                v_info.addWidget(lbl_src)
                c_layout.addLayout(v_info, 1)

                btn_rm = QPushButton("🗑️ Remove")
                btn_rm.setToolTip(f"Remove {item['name']}")
                btn_rm.setStyleSheet("""
                    QPushButton {
                        background-color: #2c2024; color: #ff6e6e; border: 1px solid #4a282d;
                        border-radius: 3px; padding: 3px 8px; font-size: 10px;
                    }
                    QPushButton:hover { background-color: #ff5252; color: #ffffff; }
                """)
                btn_rm.clicked.connect(lambda checked, n=item['name'], s=item['source']: self.uninstall_library(n, s))
                c_layout.addWidget(btn_rm)

                self.installed_list_layout.insertWidget(self.installed_list_layout.count() - 1, card)

        # 2. Populate Catalog List (filtered)
        search_query = self.txt_lib_search.text().lower().strip() if hasattr(self, 'txt_lib_search') else ""
        selected_cat = self.current_cat_filter if hasattr(self, 'current_cat_filter') else "All"

        while self.catalog_list_layout.count() > 1:
            item = self.catalog_list_layout.takeAt(0)
            if item.widget():
                item.widget().deleteLater()

        for lib in POPULAR_LIBRARIES:
            name = lib["name"]
            cat = lib["category"]
            desc = lib["desc"]

            if selected_cat != "All" and cat != selected_cat:
                continue

            if search_query:
                if search_query not in name.lower() and search_query not in desc.lower() and search_query not in cat.lower():
                    continue

            is_inst = any(name.lower() in inst for inst in installed_names) or any(name.split('/')[-1].lower() in inst for inst in installed_names)

            card = QFrame()
            border_col = "#2f4530" if is_inst else "#2d2d3e"
            card.setStyleSheet(f"""
                QFrame {{
                    background-color: #1a1a24; border: 1px solid {border_col};
                    border-radius: 4px; padding: 4px 8px;
                }}
                QFrame:hover {{ border-color: #0a84ff; }}
            """)
            c_layout = QHBoxLayout(card)
            c_layout.setContentsMargins(6, 4, 6, 4)
            c_layout.setSpacing(6)

            v_info = QVBoxLayout()
            v_info.setSpacing(2)

            h_head = QHBoxLayout()
            lbl_title = QLabel(name)
            lbl_title.setStyleSheet("color: #ffffff; font-weight: bold; font-size: 11px;")
            h_head.addWidget(lbl_title)

            lbl_cat_badge = QLabel(f" {cat} ")
            lbl_cat_badge.setStyleSheet("background-color: #232332; color: #a371f7; border-radius: 3px; font-size: 9px; font-weight: bold; padding: 1px 4px;")
            h_head.addWidget(lbl_cat_badge)
            h_head.addStretch()
            v_info.addLayout(h_head)

            lbl_desc = QLabel(desc)
            lbl_desc.setStyleSheet("color: #8e8e93; font-size: 10px;")
            v_info.addWidget(lbl_desc)

            c_layout.addLayout(v_info, 1)

            if is_inst:
                lbl_badge = QLabel("✓ Installed")
                lbl_badge.setStyleSheet("color: #3dd68c; font-weight: bold; font-size: 11px; padding: 4px 8px;")
                c_layout.addWidget(lbl_badge)
            else:
                btn_install = QPushButton("➕ Install")
                btn_install.setStyleSheet("""
                    QPushButton {
                        background-color: #1f3b58; color: #64d2ff; border: 1px solid #2d557d;
                        border-radius: 3px; padding: 4px 10px; font-size: 11px; font-weight: bold;
                    }
                    QPushButton:hover { background-color: #0a84ff; color: #ffffff; }
                """)
                btn_install.clicked.connect(lambda checked, n=name: self.install_library(n))
                c_layout.addWidget(btn_install)

            self.catalog_list_layout.insertWidget(self.catalog_list_layout.count() - 1, card)

    def install_library(self, lib_spec):
        lib_spec = lib_spec.strip()
        if not lib_spec:
            return

        ini_path = os.path.join(self.current_workspace, "platformio.ini")
        if not os.path.exists(ini_path):
            self.generate_environment(silent=True)

        self.lib_status_lbl.setText(f"⏳ Adding {lib_spec} to platformio.ini...")
        self.lib_status_lbl.setStyleSheet("color: #ffb74d; font-weight: bold;")

        try:
            with open(ini_path, "r", encoding="utf-8") as f:
                content = f.read()

            if lib_spec.lower() in content.lower():
                self.lib_status_lbl.setText(f"ℹ️ {lib_spec} is already in platformio.ini.")
                self.lib_status_lbl.setStyleSheet("color: #64d2ff; font-weight: bold;")
                self.refresh_library_views()
                return

            if "lib_deps =" in content or "lib_deps=" in content:
                content = re.sub(
                    r"(lib_deps\s*=\s*\n)",
                    r"\1    " + lib_spec + "\n",
                    content,
                    count=1
                )
            else:
                content = re.sub(
                    r"(\[env:[^\]]+\]\n)",
                    r"\1lib_deps =\n    " + lib_spec + "\n",
                    content,
                    count=1
                )

            with open(ini_path, "w", encoding="utf-8") as f:
                f.write(content)

            self.lib_status_lbl.setText(f"✓ Added {lib_spec}! Downloading via PlatformIO...")
            self.lib_status_lbl.setStyleSheet("color: #3dd68c; font-weight: bold;")

            process = QProcess(self)
            process.setWorkingDirectory(self.current_workspace)
            env = QProcessEnvironment.systemEnvironment()
            path = env.value("PATH")
            if os.path.exists(PIO_DIR) and PIO_DIR not in path:
                env.insert("PATH", f"{PIO_DIR};{path}")
            process.setProcessEnvironment(env)
            process.finished.connect(lambda code, status: self.on_pkg_install_finished(code, lib_spec))
            process.start(PIO_EXE, ["pkg", "install", "-d", self.current_workspace, "-l", lib_spec])
            self._active_pkg_process = process

            self.refresh_library_views()
            self.refresh_file_tree()
        except Exception as e:
            QMessageBox.critical(self, "Library Install Error", str(e))

    def on_pkg_install_finished(self, exit_code, lib_spec):
        try:
            if hasattr(self, 'lib_status_lbl') and self.lib_status_lbl:
                if exit_code == 0:
                    self.lib_status_lbl.setText(f"✨ Successfully installed {lib_spec}! Ready to compile.")
                    self.lib_status_lbl.setStyleSheet("color: #3dd68c; font-weight: bold;")
                else:
                    self.lib_status_lbl.setText(f"ℹ️ Added {lib_spec} to platformio.ini. (Will auto-download on build).")
                    self.lib_status_lbl.setStyleSheet("color: #64d2ff;")
            self.refresh_library_views()
        except Exception:
            pass

    def uninstall_library(self, lib_spec, source):
        reply = QMessageBox.question(
            self, "Remove Library",
            f"Are you sure you want to remove '{lib_spec}' from this project?",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No
        )
        if reply != QMessageBox.StandardButton.Yes:
            return

        if source == "platformio.ini":
            ini_path = os.path.join(self.current_workspace, "platformio.ini")
            if os.path.exists(ini_path):
                try:
                    with open(ini_path, "r", encoding="utf-8") as f:
                        lines = f.readlines()
                    new_lines = []
                    for line in lines:
                        if lib_spec.lower() in line.lower() and not line.strip().startswith("["):
                            continue
                        new_lines.append(line)
                    with open(ini_path, "w", encoding="utf-8") as f:
                        f.writelines(new_lines)

                    self.lib_status_lbl.setText(f"✓ Removed {lib_spec} from platformio.ini")
                    self.lib_status_lbl.setStyleSheet("color: #3dd68c;")
                except Exception as e:
                    QMessageBox.critical(self, "Error", f"Failed to update platformio.ini:\n{e}")
        elif source == "lib/ folder":
            dir_path = os.path.join(self.current_workspace, "lib", lib_spec)
            if os.path.exists(dir_path):
                try:
                    shutil.rmtree(dir_path)
                    self.lib_status_lbl.setText(f"✓ Removed local library {lib_spec}")
                    self.lib_status_lbl.setStyleSheet("color: #3dd68c;")
                except Exception as e:
                    QMessageBox.critical(self, "Error", f"Failed to delete {dir_path}:\n{e}")

        self.refresh_library_views()
        self.refresh_file_tree()

    # -------------------------------------------------------------------------
    # STYLING & THEME
    # -------------------------------------------------------------------------
    def apply_theme(self):
        self.setStyleSheet("""
            QMainWindow { background-color: #14141c; }
            QToolBar { background-color: #171720; border-bottom: 1px solid #282836; padding: 4px 8px; spacing: 6px; }
            QSplitter::handle { background-color: #282836; }
            QSplitter::handle:horizontal { width: 2px; }
            QSplitter::handle:vertical { height: 2px; }
            QTabWidget::pane { border: 1px solid #282836; background-color: #14141c; }
            QTabBar::tab {
                background-color: #171720; color: #8e8e93; border: 1px solid #282836; border-bottom: none;
                padding: 6px 14px; font-size: 11px; font-weight: bold;
                border-top-left-radius: 4px; border-top-right-radius: 4px; margin-right: 2px;
            }
            QTabBar::tab:selected { background-color: #1a1a24; color: #ffffff; border-top: 2px solid #0a84ff; }
            QTabBar::tab:hover { background-color: #212130; color: #d1d1dc; }
            QStatusBar { background-color: #171720; color: #8e8e93; border-top: 1px solid #282836; }
            QLabel { color: #d1d1dc; }
        """)

    # -------------------------------------------------------------------------
    # ENVIRONMENT & PORT MANAGEMENT
    # -------------------------------------------------------------------------
    def load_platformio_envs(self):
        self.combo_env.clear()
        ini_path = os.path.join(self.current_workspace, "platformio.ini")
        envs = []
        default_env = None
        if os.path.exists(ini_path):
            config = configparser.ConfigParser()
            try:
                config.read(ini_path)
                if "platformio" in config and "default_envs" in config["platformio"]:
                    default_env = config["platformio"]["default_envs"].strip()
                for section in config.sections():
                    if section.startswith("env:"):
                        envs.append(section.replace("env:", ""))
            except Exception:
                pass

        if not envs:
            preset_board = self.combo_board_presets.currentText()
            preset = BOARD_PRESETS.get(preset_board, BOARD_PRESETS["ESP32 Dev Module (WROOM-32)"])
            envs = [preset["env"]]

        self.combo_env.addItems(envs)
        if default_env and default_env in envs:
            self.combo_env.setCurrentText(default_env)

    def refresh_com_ports(self, auto=False):
        ports = list_ports.comports()
        current_devices = [p.device for p in ports]
        if auto:
            existing_devices = [self.combo_ports.itemData(i) for i in range(self.combo_ports.count())]
            if current_devices == existing_devices:
                return

        prev_device = self.get_selected_port()
        self.combo_ports.clear()
        esp_idx = -1

        for i, p in enumerate(ports):
            desc = p.description or ""
            hwid = p.hwid or ""
            is_esp = bool("1A86" in hwid or "303A" in hwid or "10C4" in hwid or
                          "CP210" in desc or "CH340" in desc or "ESP" in desc or "FTDI" in desc)
            prefix = "⭐ " if is_esp else ""
            label = f"{prefix}{p.device} ({desc})"
            self.combo_ports.addItem(label, p.device)
            if is_esp and esp_idx == -1:
                esp_idx = i

        restored = False
        if prev_device:
            for i in range(self.combo_ports.count()):
                if self.combo_ports.itemData(i) == prev_device:
                    self.combo_ports.setCurrentIndex(i)
                    restored = True
                    break

        if not restored:
            if esp_idx >= 0:
                self.combo_ports.setCurrentIndex(esp_idx)
            elif self.combo_ports.count() > 0:
                self.combo_ports.setCurrentIndex(0)

    def get_selected_port(self):
        idx = self.combo_ports.currentIndex()
        if idx >= 0:
            return self.combo_ports.itemData(idx)
        return None

    # -------------------------------------------------------------------------
    # SERIAL WORKER HANDLERS
    # -------------------------------------------------------------------------
    def toggle_serial_connection(self):
        if self.serial_worker.running:
            self.serial_worker.disconnect_serial()
        else:
            port = self.get_selected_port()
            if not port:
                QMessageBox.warning(self, "No Port Selected", "Please select a COM port first!")
                return
            baud = int(self.combo_baud.currentText())
            self.serial_worker.connect_serial(port, baud)

    def on_serial_status(self, is_connected, msg):
        if is_connected:
            self.btn_serial_toggle.setText(" 🔌 Disconnect ")
            self.btn_serial_toggle.setStyleSheet("""
                QPushButton {
                    background-color: #2c2c3a; color: #ff5252; font-weight: bold;
                    border: 1px solid #5a2e2e; border-radius: 4px; padding: 4px 10px; margin-left: 6px;
                }
                QPushButton:hover { background-color: #ff5252; color: #fff; }
            """)
            self.lbl_status_left.setText(f"Serial: {msg}")
        else:
            self.btn_serial_toggle.setText(" 🔌 Connect ")
            self.btn_serial_toggle.setStyleSheet("""
                QPushButton {
                    background-color: #2c2c3a; color: #3dd68c; font-weight: bold;
                    border: 1px solid #38384c; border-radius: 4px; padding: 4px 10px; margin-left: 6px;
                }
                QPushButton:hover { background-color: #3dd68c; color: #000; }
            """)
            self.lbl_status_left.setText(f"Serial: {msg}")

    def on_serial_line(self, text, msg_type):
        timestamp = ""
        if self.chk_timestamp.isChecked() and msg_type != "sent":
            timestamp = f"<span style='color: #6c7086;'>[{time.strftime('%H:%M:%S')}] </span>"

        if msg_type == "ok":
            html = f"{timestamp}<span style='color: #3dd68c; font-weight: bold;'>{ansi_to_html(text)}</span>"
        elif msg_type == "err":
            html = f"{timestamp}<span style='color: #ff5252; font-weight: bold;'>{ansi_to_html(text)}</span>"
        elif msg_type == "warn":
            html = f"{timestamp}<span style='color: #ffb74d;'>{ansi_to_html(text)}</span>"
        elif msg_type == "sent":
            html = f"<span style='color: #40c4ff; font-weight: bold;'>{ansi_to_html(text)}</span>"
        else:
            html = f"{timestamp}{ansi_to_html(text)}"

        self.serial_console.moveCursor(QTextCursor.MoveOperation.End)
        self.serial_console.insertHtml(html)
        if self.chk_autoscroll.isChecked():
            self.serial_console.moveCursor(QTextCursor.MoveOperation.End)

    def send_serial_line(self):
        text = self.txt_serial_send.text().strip()
        if not text:
            return
        self.txt_serial_send.clear()

        line_ending_idx = self.combo_line_ending.currentIndex()
        endings = ["\r\n", "\n", "\r", ""]
        ending = endings[line_ending_idx] if line_ending_idx < len(endings) else "\r\n"
        self.serial_worker.send_line(text, ending)

    def action_reset_esp32(self):
        if not self.serial_worker.running:
            port = self.get_selected_port()
            if port:
                self.serial_worker.connect_serial(port, int(self.combo_baud.currentText()))
            else:
                QMessageBox.warning(self, "No Port", "Connect to a COM port to reset the microcontroller.")
                return
        self.serial_worker.pulse_reset()

    def export_serial_log(self):
        path, _ = QFileDialog.getSaveFileName(self, "Export Serial Log", os.path.join(self.current_workspace, "serial_log.txt"), "Text Files (*.txt);;All Files (*)")
        if path:
            try:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(self.serial_console.toPlainText())
                QMessageBox.information(self, "Exported", f"Serial log saved to:\n{path}")
            except Exception as e:
                QMessageBox.critical(self, "Export Error", str(e))

    # -------------------------------------------------------------------------
    # PLATFORMIO BUILD & FLASH ENGINE (WITH ONE-CLICK AUTO-SETUP)
    # -------------------------------------------------------------------------
    def action_build(self):
        self.run_pio_task(upload=False)

    def action_upload(self):
        self.run_pio_task(upload=True)

    def action_clean(self):
        self.run_pio_task(clean=True)

    def run_pio_task(self, upload=False, clean=False):
        if self.is_building:
            QMessageBox.warning(self, "Task In Progress", "A build or upload task is already running!")
            return

        ini_path = os.path.join(self.current_workspace, "platformio.ini")
        if not os.path.exists(ini_path):
            created = self.generate_environment(silent=True)
            if not created:
                return

        self.action_save_all()

        env_name = self.combo_env.currentText()
        if not env_name:
            preset = BOARD_PRESETS.get(self.combo_board_presets.currentText())
            env_name = preset["env"] if preset else "esp32dev"

        self.dock_tabs.setCurrentIndex(1)

        if upload and self.serial_worker.running:
            self.was_serial_connected_before_flash = True
            self.build_console.append("<span style='color: #ffb74d;'>🔌 Smart Port Unlock: Automatically pausing Serial Monitor to allow flashing...</span><br/>")
            self.serial_worker.disconnect_serial()
        else:
            self.was_serial_connected_before_flash = False

        args = ["run", "-d", self.current_workspace, "-e", env_name]
        task_name = f"Compiling for {env_name}"
        if upload:
            args.extend(["-t", "upload"])
            port = self.get_selected_port()
            if port:
                args.extend(["--upload-port", port])
            task_name = f"Uploading to {env_name} on {port or 'auto-detected port'}"
        elif clean:
            args = ["run", "-d", self.current_workspace, "-e", env_name, "-t", "clean"]
            task_name = f"Cleaning build cache for {env_name}"

        self.build_console.clear()
        self.build_start_time = time.time()
        self.is_building = True
        self.lbl_build_status.setText("⚡ Building...")
        self.lbl_build_status.setStyleSheet("color: #ffb74d; font-weight: bold;")
        self.lbl_status_left.setText(task_name)

        cmd_display = f"{PIO_EXE} {' '.join(args)}"
        self.build_console.append(f"<span style='color: #64d2ff; font-weight: bold;'>🚀 {task_name}</span>")
        self.build_console.append(f"<span style='color: #8e8e93;'>Workspace: {self.current_workspace}</span><br/>")

        self.build_process = QProcess(self)
        self.build_process.setWorkingDirectory(self.current_workspace)

        env = QProcessEnvironment.systemEnvironment()
        path = env.value("PATH")
        if os.path.exists(PIO_DIR) and PIO_DIR not in path:
            env.insert("PATH", f"{PIO_DIR};{path}")
        self.build_process.setProcessEnvironment(env)

        self.build_process.readyReadStandardOutput.connect(self.on_build_stdout)
        self.build_process.readyReadStandardError.connect(self.on_build_stderr)
        self.build_process.finished.connect(lambda code, status: self.on_build_finished(code, upload))

        self.build_process.start(PIO_EXE, args)

    def on_build_stdout(self):
        data = self.build_process.readAllStandardOutput().data().decode("utf-8", errors="replace")
        html = ansi_to_html(data)
        self.build_console.moveCursor(QTextCursor.MoveOperation.End)
        self.build_console.insertHtml(html)
        self.build_console.moveCursor(QTextCursor.MoveOperation.End)

    def on_build_stderr(self):
        data = self.build_process.readAllStandardError().data().decode("utf-8", errors="replace")
        html = f"<span style='color: #ff5252;'>{ansi_to_html(data)}</span>"
        self.build_console.moveCursor(QTextCursor.MoveOperation.End)
        self.build_console.insertHtml(html)
        self.build_console.moveCursor(QTextCursor.MoveOperation.End)

    def on_build_finished(self, exit_code, was_upload):
        self.is_building = False
        duration = round(time.time() - self.build_start_time, 2)

        if exit_code == 0:
            self.lbl_build_status.setText(f"✓ Success ({duration}s)")
            self.lbl_build_status.setStyleSheet("color: #3dd68c; font-weight: bold;")
            self.build_console.append(f"<br/><span style='color: #3dd68c; font-weight: 900; font-size: 13px;'>✨ [SUCCESS] Finished in {duration} seconds!</span><br/>")
            self.lbl_status_left.setText("Ready")

            if was_upload and self.was_serial_connected_before_flash:
                port = self.get_selected_port()
                if port:
                    self.build_console.append("<span style='color: #3dd68c;'>🔌 Smart Reconnect: Reopening Serial Monitor...</span><br/>")
                    QTimer.singleShot(1200, lambda: self.serial_worker.connect_serial(port, int(self.combo_baud.currentText())))
                    QTimer.singleShot(1300, lambda: self.dock_tabs.setCurrentIndex(2))
        else:
            self.lbl_build_status.setText(f"✕ Failed ({duration}s)")
            self.lbl_build_status.setStyleSheet("color: #ff5252; font-weight: bold;")
            self.build_console.append(f"<br/><span style='color: #ff5252; font-weight: 900; font-size: 13px;'>❌ [FAILED] Exited with code {exit_code} ({duration}s)</span><br/>")
            self.lbl_status_left.setText("Build Failed")

    # -------------------------------------------------------------------------
    # WORKSPACE FILE TREE & MULTI-TAB EDITOR
    # -------------------------------------------------------------------------
    def refresh_file_tree(self):
        self.file_model.setRootPath(self.current_workspace)
        self.file_tree.setRootIndex(self.file_model.index(self.current_workspace))

    def on_file_tree_double_clicked(self, index):
        if not self.file_model.isDir(index):
            file_path = self.file_model.filePath(index)
            self.open_file(file_path)

    def open_initial_files(self):
        ino_files = []
        for root, dirs, files in os.walk(self.current_workspace):
            for file in files:
                if file.endswith(".ino"):
                    ino_files.append(os.path.join(root, file))
            break

        if ino_files:
            for p in ino_files:
                self.open_file(p)
            return

        primary_files = [
            os.path.join(self.current_workspace, "src", "app_main.cpp"),
            os.path.join(self.current_workspace, "src", "main.cpp"),
            os.path.join(self.current_workspace, "include", "pinout.h"),
            os.path.join(self.current_workspace, "platformio.ini")
        ]
        for p in primary_files:
            if os.path.exists(p):
                self.open_file(p)

    def open_file(self, file_path):
        norm_path = os.path.normpath(file_path)
        if norm_path in self.open_editors:
            editor = self.open_editors[norm_path]
            for i in range(self.editor_tabs.count()):
                if self.editor_tabs.widget(i) == editor:
                    self.editor_tabs.setCurrentIndex(i)
                    return

        try:
            with open(norm_path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()
        except Exception as e:
            QMessageBox.critical(self, "Open Error", f"Failed to read file:\n{e}")
            return

        editor = CodeEditor(norm_path)
        editor.setPlainText(content)
        editor.cursorPositionChanged.connect(self.update_cursor_pos)
        editor.textChanged.connect(lambda: self.on_editor_modified(editor))

        filename = os.path.basename(norm_path)
        tab_idx = self.editor_tabs.addTab(editor, filename)
        self.editor_tabs.setTabToolTip(tab_idx, norm_path)
        self.editor_tabs.setCurrentIndex(tab_idx)

        self.open_editors[norm_path] = editor
        self.lbl_status_left.setText(f"Opened {filename}")

    def on_editor_modified(self, editor):
        for i in range(self.editor_tabs.count()):
            if self.editor_tabs.widget(i) == editor:
                title = self.editor_tabs.tabText(i)
                if not title.endswith(" *"):
                    self.editor_tabs.setTabText(i, title + " *")
                break

    def on_tab_changed(self, idx):
        if idx >= 0:
            editor = self.editor_tabs.widget(idx)
            if isinstance(editor, CodeEditor):
                self.update_cursor_pos()
                self.lbl_status_left.setText(editor.file_path or "New File")

    def update_cursor_pos(self):
        editor = self.editor_tabs.currentWidget()
        if isinstance(editor, CodeEditor):
            cursor = editor.textCursor()
            line = cursor.blockNumber() + 1
            col = cursor.columnNumber() + 1
            self.lbl_cursor_pos.setText(f"Ln {line}, Col {col}")

    def close_tab(self, idx):
        if idx < 0:
            return
        editor = self.editor_tabs.widget(idx)
        if isinstance(editor, CodeEditor):
            tab_title = self.editor_tabs.tabText(idx)
            if tab_title.endswith(" *"):
                reply = QMessageBox.question(
                    self, "Save Changes?",
                    f"File '{tab_title[:-2]}' has unsaved changes.\nDo you want to save them before closing?",
                    QMessageBox.StandardButton.Save | QMessageBox.StandardButton.Discard | QMessageBox.StandardButton.Cancel
                )
                if reply == QMessageBox.StandardButton.Save:
                    self.save_editor_file(editor, idx)
                elif reply == QMessageBox.StandardButton.Cancel:
                    return

            if editor.file_path in self.open_editors:
                del self.open_editors[editor.file_path]
            self.editor_tabs.removeTab(idx)

    def action_save_current_file(self):
        idx = self.editor_tabs.currentIndex()
        if idx >= 0:
            editor = self.editor_tabs.widget(idx)
            if isinstance(editor, CodeEditor):
                self.save_editor_file(editor, idx)

    def save_editor_file(self, editor, idx):
        if not editor.file_path:
            path, _ = QFileDialog.getSaveFileName(self, "Save File", self.current_workspace)
            if not path:
                return
            editor.file_path = path

        try:
            with open(editor.file_path, "w", encoding="utf-8") as f:
                f.write(editor.toPlainText())

            filename = os.path.basename(editor.file_path)
            self.editor_tabs.setTabText(idx, filename)
            self.lbl_status_left.setText(f"Saved {filename}")
        except Exception as e:
            QMessageBox.critical(self, "Save Error", f"Failed to save file:\n{e}")

    def action_save_all(self):
        for i in range(self.editor_tabs.count()):
            editor = self.editor_tabs.widget(i)
            if isinstance(editor, CodeEditor):
                self.save_editor_file(editor, i)

    def closeEvent(self, event):
        if hasattr(self, 'terminal_tab'):
            self.terminal_tab.shutdown()
        if self.serial_worker:
            self.serial_worker.disconnect_serial()
        if hasattr(self, '_active_pkg_process') and self._active_pkg_process and self._active_pkg_process.state() == QProcess.ProcessState.Running:
            try:
                self._active_pkg_process.kill()
            except Exception:
                pass
        if self.build_process and self.build_process.state() == QProcess.ProcessState.Running:
            self.build_process.kill()
        super().closeEvent(event)


# ==============================================================================
# MAIN ENTRY POINT
# ==============================================================================
def main():
    app = QApplication(sys.argv)
    app.setStyle("Fusion")
    app.setFont(QFont("Segoe UI", 10))

    initial_workspace = None
    if len(sys.argv) > 1 and os.path.exists(sys.argv[1]):
        arg_path = os.path.abspath(sys.argv[1])
        if os.path.isdir(arg_path):
            initial_workspace = arg_path
        elif os.path.isfile(arg_path):
            initial_workspace = os.path.dirname(arg_path)

    window = MicroIdeWindow(initial_workspace)
    if len(sys.argv) > 1 and os.path.isfile(sys.argv[1]):
        window.open_file(sys.argv[1])

    window.show()
    sys.exit(app.exec())


if __name__ == "__main__":
    main()
