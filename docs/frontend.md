# Custom Arduino IDE — Frontend Design & Development Specification

> **Project:** Custom Embedded Systems IDE  
> **Frontend Reference:** Visual Studio Code Workbench  
> **Default Theme:** Dark Modern  
> **UI Framework:** React + TypeScript  
> **Desktop Framework:** Electron  
> **Code Editor:** Monaco Editor  
> **Styling:** CSS Variables + Modular CSS  
> **Design Philosophy:** Professional, minimal, modular, developer-focused.

---

# 1. Project Overview

The objective is to build a professional desktop IDE for embedded systems development, using PlatformIO Core as the underlying build and firmware-upload engine.

The frontend must provide a development experience inspired by the Visual Studio Code workbench architecture while maintaining its own branding and identity.

The application should be suitable for:

- Arduino development
- ESP32 development
- STM32 development
- AVR development
- RP2040 development
- PlatformIO projects
- C/C++ firmware development
- Embedded debugging
- Serial communication
- Sensor data visualization

**Important:** This project is not intended to be a simple Arduino IDE clone. It should be designed as a complete Embedded Systems Development Environment.

The frontend must be modular, scalable, customizable and maintainable.

# 2. Core Design Principles

Follow these design principles throughout the application.

1. Maintain a VS Code-inspired workbench architecture.
2. Use a clean, compact and professional interface.
3. Keep the code editor as the primary focus.
4. Use consistent spacing, typography and colors.
5. Avoid unnecessary gradients, excessive shadows and rounded cards.
6. Use thin borders to separate interface sections.
7. Support resizable and collapsible panels.
8. Use consistent Lucide icons.
9. Provide visual feedback for all interactive elements.
10. Make all UI components reusable.
11. Use a centralized design-token system.
12. Maintain a consistent appearance across every screen.

# 3. Application Layout Architecture

The application must have the following primary layout:

```text
┌──────────────────────────────────────────────────────────────┐
│ TITLE BAR / MENU BAR                                         │
├────┬─────────────────────────────────────────────────────────┤
│    │ EDITOR TABS                                             │
│    ├─────────────────────────────────────────────────────────┤
│ A  │                                                         │
│ C  │                                                         │
│ T  │                     CODE EDITOR                         │
│ I  │                                                         │
│ V  │                                                         │
│ I  │                                                         │
│ T  │                                                         │
│ Y  ├─────────────────────────────────────────────────────────┤
│    │ BOTTOM PANEL                                            │
│ B  │ Terminal | Output | Problems | Serial Monitor | Plotter │
│ A  │                                                         │
│ R  │                                                         │
├────┴─────────────────────────────────────────────────────────┤
│ STATUS BAR                                                   │
└──────────────────────────────────────────────────────────────┘
```

The workbench must consist of seven major regions:

1. Title bar
2. Activity bar
3. Side bar
4. Editor tab bar
5. Main editor area
6. Bottom panel
7. Status bar

The side bar and bottom panel must be independently collapsible and resizable.

The editor area must automatically occupy the remaining available space.

# 4. Design System

## 4.1 Default Color Palette

Use the following color tokens as the initial Dark Modern theme.

```css
:root {
    /* Main backgrounds */
    --bg-main: #1E1E1E;
    --bg-sidebar: #252526;
    --bg-activity: #333333;
    --bg-panel: #181818;
    --bg-titlebar: #3C3C3C;
    --bg-editor-tab: #2D2D2D;
    --bg-editor-active: #1E1E1E;
    --bg-hover: #2A2D2E;
    --bg-selected: #04395E;

    /* Borders */
    --border-primary: #3C3C3C;
    --border-secondary: #2B2B2B;
    --border-focus: #007ACC;

    /* Typography */
    --text-primary: #D4D4D4;
    --text-secondary: #9D9D9D;
    --text-muted: #6E7681;
    --text-disabled: #666666;

    /* Accent */
    --accent-primary: #007ACC;
    --accent-hover: #1177BB;
    --accent-active: #005A9E;

    /* Semantic colors */
    --success: #4CAF50;
    --warning: #CCA700;
    --error: #F14C4C;
    --info: #3794FF;

    /* Editor syntax */
    --syntax-keyword: #569CD6;
    --syntax-function: #DCDCAA;
    --syntax-string: #CE9178;
    --syntax-comment: #6A9955;
    --syntax-variable: #9CDCFE;
    --syntax-number: #B5CEA8;
    --syntax-type: #4EC9B0;

    /* Layout */
    --activity-width: 48px;
    --sidebar-width: 250px;
    --sidebar-min-width: 170px;
    --sidebar-max-width: 450px;

    --titlebar-height: 38px;
    --editor-tabs-height: 36px;
    --statusbar-height: 24px;

    --panel-default-height: 220px;
    --panel-min-height: 100px;

    /* Borders and corners */
    --border-width: 1px;
    --radius-small: 3px;
    --radius-medium: 6px;

    /* Spacing */
    --space-1: 4px;
    --space-2: 8px;
    --space-3: 12px;
    --space-4: 16px;
    --space-5: 20px;
    --space-6: 24px;
}
```

Never hardcode colors throughout individual components. All colors must reference centralized theme variables.

## 4.2 Typography

Use two primary font families.

**Interface font: Inter**

Apply to:
- Menu bar
- Sidebar
- Buttons
- Dialogs
- Tooltips
- Settings
- Notifications
- Status bar

**Code font: JetBrains Mono**

Apply to:
- Monaco Editor
- Terminal
- Serial Monitor
- Code snippets
- Build logs
- Debug console

Font sizes:

| Element | Size |
|---|---:|
| Main menu | 13px |
| Sidebar text | 13px |
| Sidebar heading | 11px |
| Editor code | 14px |
| Editor line numbers | 12px |
| Terminal | 13px |
| Status bar | 12px |
| Tooltips | 12px |
| Dialog heading | 18px |
| Main section heading | 15px |

Font weights:

- Regular: 400
- Medium: 500
- Semibold: 600

Use appropriate fallbacks if the preferred fonts are unavailable.

# 5. Title Bar

Height: 38px.

The title bar must contain:

### Left section
- Application logo
- Application name
- Main menus

### Main menus

```text
File
Edit
Selection
View
Go
Project
Build
Upload
Debug
Tools
Help
```

### Center section
- Project name
- Search / Command Center
- Current project indicator

### Right section
- Build button
- Upload button
- Debug button
- Panel layout controls
- Window minimize
- Window maximize
- Window close

### Menu interactions

Every menu must open a dropdown when clicked.

Dropdown menus must support:
- Hover highlighting
- Keyboard navigation
- Keyboard shortcuts
- Separators
- Disabled menu items
- Submenus
- Click outside to close

Example File menu:

```text
File
 ├── New File
 ├── New Project
 ├── Open File
 ├── Open Folder
 ├── Open Recent
 ├── Save
 ├── Save As
 ├── Save All
 ├── Close Editor
 └── Exit
```

# 6. Activity Bar

Width: 48px.

Position: Far left.

Background: `--bg-activity`.

The activity bar must contain vertically arranged navigation icons.

Recommended navigation:

| Icon | Section |
|---|---|
| files | Explorer |
| search | Search |
| git-branch | Source Control |
| layout-grid | Boards |
| library | Libraries |
| plug | Extensions |
| bug | Debug |
| radio-tower | Devices |
| settings | Settings |

Requirements:

- Use Lucide icons.
- Icon dimensions: 20px.
- Center icons horizontally.
- Use 8px vertical spacing.
- Highlight active navigation.
- Use a 2px blue vertical active indicator.
- Display tooltips on hover.
- Support custom activity-bar ordering in future versions.

The active icon must have a visually distinct state.

# 7. Side Bar

Default width: 250px.

Minimum width: 170px.

Maximum width: 450px.

The sidebar content changes depending on the selected Activity Bar item.

## 7.1 Explorer

The Explorer is the default sidebar.

It must contain:

### Explorer heading
- Explorer title
- Collapse all
- New file
- New folder
- Refresh
- More actions

### Project file tree

Example:

```text
MY_ESP32_PROJECT
│
├── include/
│
├── lib/
│
├── src/
│   └── main.cpp
│
├── test/
│
├── platformio.ini
│
├── README.md
│
└── .gitignore
```

### File tree functionality

- Expand folders
- Collapse folders
- Create files
- Create folders
- Rename files
- Delete files
- Open files
- Drag and drop
- Right-click context menu
- File type icons
- Unsaved-file indicators
- Selected-file highlighting

File icons should be visually consistent.

Recommended file associations:

- `.cpp`: C++ icon
- `.h`: Header icon
- `.c`: C icon
- `.hpp`: C++ header icon
- `.ino`: Arduino icon
- `.json`: JSON icon
- `.ini`: Configuration icon
- `.md`: Markdown icon
- `.txt`: Text icon

## 7.2 Search

Provide workspace-wide search.

Features:
- Search text
- Replace text
- Case-sensitive search
- Whole-word search
- Regular expression search
- Search result grouping by file
- Click result to navigate to source line

## 7.3 Source Control

Provide a Git-oriented interface.

Features:
- Changed files
- Staged files
- Unstaged files
- Commit message field
- Commit button
- Refresh
- Branch information
- Diff viewer

## 7.4 Board Manager

Create a dedicated embedded board configuration section.

Display:

```text
BOARD CONFIGURATION

Board
ESP32 Dev Module

Platform
Espressif 32

Framework
Arduino

Environment
esp32dev

Upload Protocol
esptool

Upload Speed
921600

Port
COM5
```

All configuration values must be editable through appropriate dropdowns or inputs.

## 7.5 Library Manager

Provide a library management interface.

Features:
- Search libraries
- Installed libraries
- Available libraries
- Library versions
- Install library
- Update library
- Remove library
- Library dependencies

Display library name, version, description and installation status.

## 7.6 Extensions

Create an extension marketplace layout.

Features:
- Search extensions
- Installed extensions
- Recommended extensions
- Install
- Uninstall
- Enable
- Disable
- Extension details

The initial frontend can use mock extension data until backend integration is implemented.

# 8. Main Code Editor

The editor must be implemented using Monaco Editor.

Do not build a code editor from scratch.

## 8.1 Editor requirements

- C/C++ syntax highlighting
- Arduino syntax highlighting
- Line numbers
- Code folding
- Bracket matching
- Auto indentation
- Auto closing brackets
- Auto closing quotes
- Word wrapping
- Minimap
- Find and replace
- Multiple cursors
- Selection highlighting
- Error underlining
- Warning underlining
- Hover information
- Code formatting
- Keyboard shortcuts
- Undo and redo
- Code navigation
- Scrollbar customization

## 8.2 Editor appearance

```text
Background: #1E1E1E
Foreground: #D4D4D4
Font: JetBrains Mono
Font Size: 14px
Line Height: 22px
Cursor: 2px
Line Number Color: #858585
Active Line: #2A2D2E
Selection: #264F78
Minimap: Enabled
```

## 8.3 Syntax highlighting

| Element | Color |
|---|---|
| Keywords | #569CD6 |
| Functions | #DCDCAA |
| Strings | #CE9178 |
| Comments | #6A9955 |
| Variables | #9CDCFE |
| Numbers | #B5CEA8 |
| Types | #4EC9B0 |

Configure Monaco's C/C++ language support and custom Arduino language associations.

## 8.4 Editor tabs

The tab bar must support:

- Multiple open files
- Active tab indicator
- Unsaved-file dot
- Close button
- Tab context menu
- Drag and reorder tabs
- Close all
- Close others
- Close saved
- Split editor
- Pin tab

Editor tabs must preserve their open-file state when switching between sidebar sections.

## 8.5 Editor context menu

Right-clicking the editor should provide:

```text
Go to Definition
Peek Definition
Find References
Rename Symbol
---------------------
Format Document
Format Selection
---------------------
Cut
Copy
Paste
Select All
---------------------
Find
Replace
```

Only display commands that are implemented and available in the current editor context.

# 9. Bottom Panel

Default height: 220px.

Minimum height: 100px.

The bottom panel must be resizable and collapsible.

Recommended tabs:

```text
PROBLEMS
OUTPUT
DEBUG CONSOLE
TERMINAL
SERIAL MONITOR
SERIAL PLOTTER
BUILD MONITOR
```

## 9.1 Problems Panel

Display:
- Compilation errors
- Warnings
- Information messages
- File name
- Line number
- Error description

Use semantic colors.

Clicking an error must navigate to the corresponding editor location.

## 9.2 Output Panel

Display application and PlatformIO logs.

Support:
- Timestamp
- Log level
- Search
- Clear
- Auto-scroll
- Copy
- Export logs

## 9.3 Terminal Panel

Use xterm.js.

Features:
- Terminal input
- Terminal output
- Multiple terminal sessions
- Clear terminal
- New terminal
- Close terminal
- Terminal resize
- Copy and paste

The terminal should support PlatformIO CLI commands.

Example:

```bash
pio project init
pio run
pio run -t upload
pio device monitor
pio pkg update
```

## 9.4 Serial Monitor

This is a major feature of the embedded IDE.

The Serial Monitor must contain:

### Toolbar

```text
Port: COM5
Baud: 115200
Line Ending: Both NL & CR

[Connect] [Disconnect] [Clear] [Save Log]
```

### Output area

- Monospaced text
- Dark background
- Auto-scroll
- Timestamps
- Received-data display
- Transmitted-data display
- Error highlighting

### Input area

- Command input
- Send button
- Line-ending selector
- Send-on-enter option

### Additional controls

- Pause output
- Resume output
- Clear monitor
- Save log
- Copy selected text
- Timestamp toggle
- Auto-scroll toggle
- Reconnect on disconnect

Serial Monitor must support configurable baud rates:

```text
300
1200
2400
4800
9600
19200
38400
57600
74880
115200
230400
460800
921600
```

## 9.5 Serial Plotter

Create a real-time data visualization panel.

Features:
- Multiple data series
- Automatic axis scaling
- Manual axis scaling
- Pause and resume
- Clear graph
- Data legend
- Series visibility toggle
- Time axis
- Export CSV
- Configurable sampling window

Support simple comma-separated numeric serial data.

Example:

```text
23.5,45.2,12.4
24.1,46.0,13.2
24.8,46.8,14.0
```

Use a charting library such as uPlot or another suitable lightweight plotting library.

## 9.6 Build Monitor

Display:

- Current build environment
- Build progress
- Build stage
- Compilation output
- Total build time
- Memory usage when available
- Flash usage when available
- Build result

Example:

```text
BUILDING PROJECT

Environment: esp32dev

[████████████░░░░░] 72%

Compiling...
Linking...
Generating firmware...

Status: BUILDING
```

Do not fabricate build percentages or hardware metrics. Show real progress when available and indeterminate progress otherwise.

# 10. Status Bar

Height: 24px.

Position: Bottom of application.

Background: Accent blue by default.

Recommended content:

```text
[Git Branch]
[Errors: 0]
[Warnings: 0]

[Board: ESP32 Dev Module]
[Environment: esp32dev]
[Port: COM5]
[Baud: 115200]

[Ln 12, Col 5]
[UTF-8]
[CRLF]
[C++]
```

The status bar must be context-aware.

Examples:

- Update the selected board when board configuration changes.
- Update the port when the connected device changes.
- Update the language when the active editor file changes.
- Update error counts after compilation.
- Update line and column based on cursor position.

Make relevant status-bar items clickable.

# 11. Command Palette

Shortcut: `Ctrl + Shift + P`.

Create a centered command palette with:

- Search input
- Fuzzy search
- Command categories
- Keyboard navigation
- Enter to execute
- Escape to close
- Recently used commands

Suggested commands:

```text
Build Project
Upload Firmware
Clean Build
Build and Upload
Select Board
Select Environment
Select Serial Port
Open Serial Monitor
Open Serial Plotter
Install Library
Update Libraries
Format Document
Open Terminal
Open Settings
Change Theme
```

Commands must be registered in a centralized command registry.

# 12. Buttons and Interaction Design

Use consistent button styles.

## Primary Button

Used for important operations.

Example:
- Build
- Upload
- Connect

## Secondary Button

Used for supporting actions.

Example:
- Refresh
- Clear
- Cancel

## Icon Button

Used in compact toolbars.

Example:
- Settings
- Close
- Search
- Minimize
- Maximize

## Button states

Every interactive button must support:

- Default
- Hover
- Active
- Focus
- Disabled
- Loading

Use subtle transitions of approximately 120–180ms.

Avoid unnecessary animation.

# 13. Dialogs and Notifications

## Dialogs

Use consistent modal dialogs.

Required dialogs:

- New Project
- Open Project
- Select Board
- Select Port
- Install Library
- Delete File
- Application Settings
- Keyboard Shortcuts
- About Application

Dialog dimensions should adapt to content.

Recommended visual styling:

```text
Background: #252526
Border: #3C3C3C
Radius: 6px
Title: 18px
Body: 13px
Padding: 20px
```

## Notifications

Use toast notifications instead of browser alert boxes.

Notification types:

- Success
- Error
- Warning
- Information
- Progress

Examples:

```text
Build completed successfully.

Firmware uploaded successfully.

Serial device disconnected.

Library installation failed.
```

Notifications must have appropriate icons, timestamps where useful, and optional action buttons.

# 14. Context Menus

Support context menus in:

- Explorer
- Editor
- Editor tabs
- Terminal
- Serial Monitor
- Board Manager
- Library Manager

Context menus must:

- Open at the cursor position.
- Stay within the application viewport.
- Close when clicking outside.
- Support keyboard navigation.
- Have consistent separators.
- Show keyboard shortcuts when applicable.

# 15. Settings Interface

Create a dedicated settings interface.

Categories:

```text
Appearance
Editor
Workbench
Terminal
Serial Monitor
Serial Plotter
PlatformIO
Board Configuration
Build Settings
Upload Settings
Debugger
Libraries
Keyboard Shortcuts
Extensions
```

## Appearance settings

- Theme selection
- UI font
- UI font size
- Editor font
- Editor font size
- Icon theme
- Activity bar visibility
- Sidebar visibility
- Panel position

## Editor settings

- Minimap
- Line numbers
- Word wrap
- Auto indentation
- Tab size
- Font ligatures
- Bracket pair coloring
- Auto save
- Format on save

## Serial settings

- Default baud rate
- Default line ending
- Timestamp
- Auto-scroll
- Reconnect behavior

Settings must be persistent across application restarts.

# 16. Theme Support

Initially implement:

1. Dark Modern
2. Light Modern

The application must use a centralized theme system.

Do not duplicate component styles for each theme.

Instead, change CSS variables dynamically.

Example:

```css
[data-theme="dark"] {
    --bg-main: #1E1E1E;
    --bg-sidebar: #252526;
    --text-primary: #D4D4D4;
    --border-primary: #3C3C3C;
}

[data-theme="light"] {
    --bg-main: #FFFFFF;
    --bg-sidebar: #F3F3F3;
    --text-primary: #333333;
    --border-primary: #E5E5E5;
}
```

Theme changes must update:
- Workbench
- Monaco Editor
- Terminal
- Dialogs
- Menus
- Notifications
- All embedded development panels

# 17. Recommended Frontend Technology Stack

Use the following technologies:

| Technology | Purpose |
|---|---|
| React | Frontend UI |
| TypeScript | Type safety |
| Electron | Desktop application |
| Monaco Editor | Code editing |
| CSS Modules / CSS variables | Styling |
| Zustand | Application state |
| Lucide React | Icons |
| xterm.js | Terminal |
| uPlot | Serial visualization |
| React DnD or equivalent | Drag and drop |
| React Resizable Panels | Resizable workbench |
| Vite | Frontend build system |

Use existing maintained packages where appropriate.

Do not introduce unnecessary UI component libraries that conflict with the intended VS Code-inspired design.

# 18. Recommended Folder Structure

Organize the frontend using a modular architecture.

```text
src/
│
├── app/
│   ├── App.tsx
│   ├── AppProviders.tsx
│   └── routes.ts
│
├── components/
│   │
│   ├── workbench/
│   │   ├── Workbench.tsx
│   │   ├── TitleBar.tsx
│   │   ├── MenuBar.tsx
│   │   ├── ActivityBar.tsx
│   │   ├── SideBar.tsx
│   │   ├── EditorArea.tsx
│   │   ├── BottomPanel.tsx
│   │   └── StatusBar.tsx
│   │
│   ├── explorer/
│   │   ├── Explorer.tsx
│   │   ├── FileTree.tsx
│   │   ├── FileTreeItem.tsx
│   │   └── ExplorerToolbar.tsx
│   │
│   ├── editor/
│   │   ├── CodeEditor.tsx
│   │   ├── EditorTabs.tsx
│   │   ├── EditorTab.tsx
│   │   └── EditorContextMenu.tsx
│   │
│   ├── panels/
│   │   ├── ProblemsPanel.tsx
│   │   ├── OutputPanel.tsx
│   │   ├── TerminalPanel.tsx
│   │   ├── SerialMonitor.tsx
│   │   ├── SerialPlotter.tsx
│   │   ├── BuildMonitor.tsx
│   │   └── DebugConsole.tsx
│   │
│   ├── boards/
│   │   ├── BoardManager.tsx
│   │   └── BoardConfiguration.tsx
│   │
│   ├── libraries/
│   │   └── LibraryManager.tsx
│   │
│   ├── extensions/
│   │   └── ExtensionManager.tsx
│   │
│   ├── settings/
│   │   ├── Settings.tsx
│   │   ├── AppearanceSettings.tsx
│   │   ├── EditorSettings.tsx
│   │   └── SerialSettings.tsx
│   │
│   ├── dialogs/
│   ├── menus/
│   ├── notifications/
│   └── common/
│
├── hooks/
│   ├── useTheme.ts
│   ├── useWorkbench.ts
│   ├── useEditor.ts
│   └── usePanel.ts
│
├── stores/
│   ├── appStore.ts
│   ├── editorStore.ts
│   ├── projectStore.ts
│   ├── panelStore.ts
│   ├── deviceStore.ts
│   └── settingsStore.ts
│
├── services/
│   ├── commandService.ts
│   ├── notificationService.ts
│   └── platformioService.ts
│
├── themes/
│   ├── dark.css
│   ├── light.css
│   └── tokens.css
│
├── styles/
│   ├── global.css
│   ├── typography.css
│   ├── layout.css
│   └── animations.css
│
├── types/
│   ├── editor.ts
│   ├── project.ts
│   ├── device.ts
│   └── workbench.ts
│
└── main.tsx
```

Keep the frontend independent from the PlatformIO execution implementation. Communicate with backend services through well-defined interfaces.

# 19. Application State Management

Use Zustand or an equivalent state management system.

Create separate state stores for:

- Application state
- Editor state
- Project state
- Workbench layout
- Panel state
- Device state
- Theme and settings

Example application state:

```ts
interface AppState {
    activeView: string;
    activePanel: string;
    sidebarVisible: boolean;
    bottomPanelVisible: boolean;
    currentTheme: "dark" | "light";
}
```

Example editor state:

```ts
interface EditorState {
    openFiles: string[];
    activeFile: string | null;
    activeTab: string | null;
    unsavedFiles: string[];
}
```

Do not put all application state into one enormous component.

# 20. Responsive and Resizable Layout

Although the primary target is desktop, the application must handle different window dimensions.

Requirements:

- Minimum supported window size: 1000 × 650px.
- Sidebar can be resized.
- Bottom panel can be resized.
- Activity bar remains fixed.
- Editor automatically adjusts.
- Toolbars must avoid unnecessary wrapping.
- Panels should support collapse and expand.
- Important controls must remain accessible at smaller window sizes.

Do not design the application as a static dashboard.

# 21. Accessibility and Keyboard Shortcuts

Support keyboard navigation wherever possible.

Recommended shortcuts:

| Shortcut | Action |
|---|---|
| Ctrl + Shift + P | Command palette |
| Ctrl + S | Save file |
| Ctrl + Shift + S | Save as |
| Ctrl + O | Open file |
| Ctrl + Shift + E | Explorer |
| Ctrl + Shift + F | Search |
| Ctrl + ` | Toggle terminal |
| Ctrl + B | Toggle sidebar |
| Ctrl + Shift + M | Problems |
| F5 | Start debugging |
| Ctrl + Shift + B | Build project |
| Ctrl + Shift + U | Upload firmware |

Use proper focus indicators, accessible labels, tooltips and appropriate contrast.

# 22. Frontend Performance Requirements

The IDE must remain responsive during development.

Requirements:

- Avoid unnecessary component re-rendering.
- Use lazy loading for nonessential views.
- Avoid loading every panel at application startup.
- Keep editor instances stable.
- Use virtualization for large file trees and logs.
- Use efficient serial output rendering.
- Limit chart rendering frequency.
- Debounce expensive search operations.
- Avoid blocking the renderer during compilation.

The renderer must never execute long-running compilation processes directly.

# 23. Frontend and Backend Integration Contract

The frontend must be designed to integrate with PlatformIO Core through the Electron backend.

The following operations should eventually be exposed through safe, typed application services:

```ts
interface IDEBackend {
    openProject(): Promise<void>;

    buildProject(
        environment?: string
    ): Promise<void>;

    uploadFirmware(
        environment?: string,
        port?: string
    ): Promise<void>;

    cleanProject(): Promise<void>;

    listSerialPorts(): Promise<SerialPort[]>;

    connectSerial(
        port: string,
        baudRate: number
    ): Promise<void>;

    disconnectSerial(): Promise<void>;

    installLibrary(
        library: string
    ): Promise<void>;
}
```

The actual API must be implemented in the Electron main process and exposed through a restricted preload bridge.

Do not expose unrestricted Node.js or shell execution to the renderer.

Use real backend data when available. During frontend development, mock data is acceptable, but clearly separate mock services from real services.

# 24. Development Phases

Build the frontend incrementally.

## Phase 1 — Workbench Foundation

Implement:

- Application shell
- Title bar
- Menu bar
- Activity bar
- Sidebar
- Editor region
- Bottom panel
- Status bar
- Theme system

## Phase 2 — Editor

Implement:

- Monaco Editor
- Editor tabs
- File tree integration
- Syntax highlighting
- Editor context menu
- Keyboard shortcuts

## Phase 3 — Embedded Development UI

Implement:

- Board Manager
- Library Manager
- Project configuration
- Build toolbar
- Upload toolbar

## Phase 4 — Communication Panels

Implement:

- Terminal
- Serial Monitor
- Serial Plotter
- Device selection
- Connection status

## Phase 5 — Advanced UI

Implement:

- Command palette
- Settings
- Notifications
- Debug interface
- Source control
- Extension interface

## Phase 6 — Polish

Implement:

- Light theme
- Animations
- UI persistence
- Keyboard navigation
- Responsive behavior
- Performance optimization
- Accessibility testing

# 25. Final Quality Requirements

The finished frontend must satisfy the following requirements:

- [ ] Professional VS Code-inspired workbench.
- [ ] Consistent design tokens.
- [ ] Inter and JetBrains Mono typography.
- [ ] Dark Modern theme.
- [ ] Light Modern theme.
- [ ] Functional menu bar.
- [ ] Functional activity bar.
- [ ] Dynamic sidebar navigation.
- [ ] Interactive project explorer.
- [ ] Monaco code editor.
- [ ] Multiple editor tabs.
- [ ] Resizable bottom panel.
- [ ] Functional terminal interface.
- [ ] Serial Monitor interface.
- [ ] Serial Plotter interface.
- [ ] Build Monitor interface.
- [ ] Board Manager interface.
- [ ] Library Manager interface.
- [ ] Command palette.
- [ ] Settings interface.
- [ ] Notifications and dialogs.
- [ ] Context menus.
- [ ] Keyboard shortcuts.
- [ ] Persistent UI settings.
- [ ] Consistent icons and hover states.
- [ ] Proper component architecture.
- [ ] Electron-safe frontend/backend communication.

# 26. Instructions for AI Coding Agents

When implementing this specification, follow these instructions strictly:

1. First inspect the existing repository and understand its current architecture.
2. Do not delete or overwrite existing working functionality.
3. Establish the global design system before creating individual components.
4. Implement the application shell first.
5. Use reusable React components.
6. Use TypeScript for all application logic.
7. Keep styling modular and consistent.
8. Do not create a generic dashboard-style UI.
9. Do not use oversized cards for ordinary IDE panels.
10. Follow the VS Code-inspired compact workbench layout.
11. Use actual Lucide icons instead of emoji.
12. Ensure all visible buttons have meaningful interactions.
13. Avoid placeholder buttons that do nothing.
14. Use mock services only when the actual backend is not ready.
15. Never fabricate build, upload or device status.
16. Keep the frontend architecture ready for PlatformIO integration.
17. Test the application after implementing each phase.
18. Do not implement all features inside one large React component.

**Most important:** Visual consistency is a priority. Every panel, button, menu, icon, dialog, input and editor component must feel like part of the same professional desktop development environment.

The final result should look and behave like a dedicated embedded engineering IDE, not a website that happens to contain a code editor.

---

**END OF FRONTEND SPECIFICATION**