import React from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { Cpu, CheckCircle2 } from 'lucide-react';
import { notificationService } from '../../services/notificationService';

export const BoardManager: React.FC = () => {
  const { boardConfig, setBoardConfig } = useProjectStore();
  const { availablePorts } = useDeviceStore();

  const boards = [
    { name: 'ESP32 Dev Module', platform: 'Espressif 32', framework: 'Arduino', env: 'esp32dev' },
    { name: 'ESP32-S3 DevKitC-1', platform: 'Espressif 32', framework: 'Arduino', env: 'esp32-s3-devkitc-1' },
    { name: 'Arduino Uno (ATmega328P)', platform: 'Atmel AVR', framework: 'Arduino', env: 'uno' },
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
            value={boardConfig.port}
            onChange={(e) => setBoardConfig({ port: e.target.value })}
            style={{ width: '100%' }}
          >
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
        <span>Hardware toolchain synchronized with platformio.ini</span>
      </div>
    </div>
  );
};
