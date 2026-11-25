import React from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { useEditorStore } from '../../stores/editorStore';
import { Cpu, CheckCircle2, Sparkles, RotateCcw, FolderPlus } from 'lucide-react';
import { notificationService } from '../../services/notificationService';

export const BoardManager: React.FC = () => {
  const { boardConfig, setBoardConfig, convertInoSketch, restoreOriginalFirmware, projectName } = useProjectStore();
  const { openFileFromDisk } = useEditorStore();
  const { availablePorts, connection, setPort } = useDeviceStore();
  const selectedPort = availablePorts.some((port) => port.port === connection.port)
    ? connection.port
    : availablePorts.some((port) => port.port === boardConfig.port)
      ? boardConfig.port
      : '';

  const boards = [
    { name: 'ESP32 Dev Module', platform: 'Espressif 32', framework: 'Arduino', env: 'esp32dev' },
    { name: 'ESP32-S3 DevKitC-1', platform: 'Espressif 32', framework: 'Arduino', env: 'esp32-s3-devkitc-1' },
    { name: 'Arduino Uno (ATmega328P)', platform: 'Atmel AVR', framework: 'Arduino', env: 'uno' },
    { name: 'Arduino Nano (ATmega328P)', platform: 'Atmel AVR', framework: 'Arduino', env: 'nanoatmega328' },
    { name: 'Arduino Mega 2560', platform: 'Atmel AVR', framework: 'Arduino', env: 'megaatmega2560' },
    { name: 'NodeMCU-32S', platform: 'Espressif 32', framework: 'Arduino', env: 'nodemcu32s' },
    { name: 'ESP32-C3 DevKitM-1', platform: 'Espressif 32', framework: 'Arduino', env: 'esp32c3' },
    { name: 'Raspberry Pi Pico (RP2040)', platform: 'Raspberry Pi RP2040', framework: 'Arduino', env: 'pico' },
    { name: 'Arduino Nano RP2040 Connect', platform: 'Raspberry Pi RP2040', framework: 'Arduino', env: 'nanorp2040connect' },
    { name: 'STM32 BluePill (F103C8)', platform: 'ST STM32', framework: 'Arduino', env: 'bluepill_f103c8' },
  ];

  const uploadSpeeds = [115200, 230400, 460800, 921600];
  const uploadProtocols = ['esptool', 'stlink', 'jlink', 'arduino', 'dfu'];

  const handleBoardChange = (boardName: string) => {
    const selected = boards.find((b) => b.name === boardName);
    if (selected) {
      setBoardConfig({
        board: selected.name,
        platform: selected.platform,
        framework: selected.framework,
        environment: selected.env,
      });
      notificationService.success(`Switched target board to ${selected.name}`);
    }
  };

  const handleConvertInoNewProject = async () => {
    try {
      const res = await convertInoSketch({ asNewProject: true });
      if (res && res.success) {
        notificationService.success(
          `Created standalone project "${res.projectName}" for ${res.boardProfile?.name || 'ESP32'}!`
        );
        await openFileFromDisk('src/main.cpp');
      } else if (res && !res.canceled) {
        notificationService.error(res.error || 'Conversion failed');
      }
    } catch (e: any) {
      notificationService.error(e.message);
    }
  };

  const handleConvertInoInplace = async () => {
    try {
      const res = await convertInoSketch({ asNewProject: false });
      if (res && res.success) {
        notificationService.success(
          `Transpiled sketch into ${projectName}! Generated ${res.prototypesExtracted} prototypes.`
        );
        await openFileFromDisk('src/main.cpp');
      } else if (res && !res.canceled) {
        notificationService.error(res.error || 'Conversion failed');
      }
    } catch (e: any) {
      notificationService.error(e.message);
    }
  };

  const handleRestoreFirmware = async () => {
    try {
      const res = await restoreOriginalFirmware();
      if (res && res.success) {
        notificationService.success(`Restored original multi-file firmware from archive!`);
        await openFileFromDisk('src/main.cpp');
      } else {
        notificationService.error(res?.error || 'No firmware archive found to restore.');
      }
    } catch (e: any) {
      notificationService.error(e.message);
    }
  };

  return (
    <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Cpu size={16} color="var(--accent-primary)" />
        <span className="text-sidebar-heading">BOARD CONFIGURATION</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
            Board
          </label>
          <select
            value={boardConfig.board}
            onChange={(e) => handleBoardChange(e.target.value)}
            style={{ width: '100%' }}
          >
            {boards.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
            Platform
          </label>
          <input type="text" readOnly value={boardConfig.platform} style={{ width: '100%', opacity: 0.8 }} />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
            Framework
          </label>
          <input type="text" readOnly value={boardConfig.framework} style={{ width: '100%', opacity: 0.8 }} />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
            Environment
          </label>
          <input
            type="text"
            value={boardConfig.environment}
            onChange={(e) => setBoardConfig({ environment: e.target.value })}
            style={{ width: '100%' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
            Upload Protocol
          </label>
          <select
            value={boardConfig.uploadProtocol}
            onChange={(e) => setBoardConfig({ uploadProtocol: e.target.value })}
            style={{ width: '100%' }}
          >
            {uploadProtocols.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
            Upload Speed (Baud)
          </label>
          <select
            value={boardConfig.uploadSpeed}
            onChange={(e) => setBoardConfig({ uploadSpeed: Number(e.target.value) })}
            style={{ width: '100%' }}
          >
            {uploadSpeeds.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
            Port
          </label>
          <select
            value={selectedPort}
            onChange={(e) => {
              setPort(e.target.value);
              setBoardConfig({ port: e.target.value });
            }}
            style={{ width: '100%' }}
          >
            <option value="" disabled>
              {availablePorts.length > 0 ? 'Select a detected serial port' : 'No serial ports detected'}
            </option>
            {availablePorts.map((p) => (
              <option key={p.port} value={p.port}>
                {p.port} - {p.description || p.manufacturer || 'Serial Device'}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '8px',
          backgroundColor: 'rgba(76, 175, 80, 0.1)',
          border: '1px solid rgba(76, 175, 80, 0.3)',
          borderRadius: 'var(--radius-small)',
          fontSize: '11px',
          color: 'var(--success)',
        }}
      >
        <CheckCircle2 size={14} />
        <span>Hardware toolchain synchronized with active project configuration</span>
      </div>

      <div style={{ marginTop: '8px', borderTop: '1px solid var(--border-secondary)', paddingTop: '12px' }}>
        <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
          ARDUINO TO AETHER IDE CONVERTER
        </span>
        <button
          onClick={handleConvertInoNewProject}
          style={{
            width: '100%',
            padding: '8px',
            backgroundColor: 'var(--accent-primary)',
            color: '#fff',
            border: 'none',
            borderRadius: 'var(--radius-small)',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            marginBottom: '6px',
          }}
        >
          <Sparkles size={14} />
          Convert .ino to New Project (Recommended)
        </button>
        <button
          onClick={handleConvertInoInplace}
          style={{
            width: '100%',
            padding: '6px',
            backgroundColor: 'rgba(255, 255, 255, 0.05)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-primary)',
            borderRadius: 'var(--radius-small)',
            cursor: 'pointer',
            fontSize: '11px',
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            marginBottom: '6px',
          }}
        >
          <FolderPlus size={13} />
          Convert In-Place in Current Workspace
        </button>
        <button
          onClick={handleRestoreFirmware}
          style={{
            width: '100%',
            padding: '6px',
            backgroundColor: 'transparent',
            color: 'var(--text-secondary)',
            border: '1px solid var(--border-secondary)',
            borderRadius: 'var(--radius-small)',
            cursor: 'pointer',
            fontSize: '11px',
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}
        >
          <RotateCcw size={13} />
          Restore Original Multi-file Firmware
        </button>
        <span style={{ display: 'block', fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px' }}>
          Creates a standalone project folder with hardware configuration & C++ transpiled source without modifying existing files.
        </span>
      </div>
    </div>
  );
};
