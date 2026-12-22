import React, { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../../stores/projectStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { useToolchainStore } from '../../stores/toolchainStore';
import { useAppStore } from '../../stores/appStore';
import { Cpu, CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react';
import { notificationService } from '../../services/notificationService';
import { SidebarViewHeader } from '../common/SidebarViewHeader';
import {
  BOARD_DEFINITIONS,
  CORE_AFFINITY_OPTIONS,
  CORE_DEBUG_LEVEL_OPTIONS,
  CPU_FREQ_OPTIONS,
  DEFAULT_ESP32_TOOL_OPTIONS,
  ERASE_FLASH_OPTIONS,
  FLASH_FREQ_OPTIONS,
  FLASH_MODE_OPTIONS,
  FLASH_SIZE_OPTIONS,
  JTAG_ADAPTER_OPTIONS,
  PARTITION_SCHEME_OPTIONS,
  PROGRAMMER_OPTIONS,
  PSRAM_OPTIONS,
  UPLOAD_SPEED_OPTIONS,
  ZIGBEE_MODE_OPTIONS,
} from '../../constants/esp32Tools';

export const BoardManager: React.FC = () => {
  const {
    boardConfig,
    setBoardConfig,
    selectPortWithBoardRestore,
  } = useProjectStore(
    useShallow((s) => ({
      boardConfig: s.boardConfig,
      setBoardConfig: s.setBoardConfig,
      selectPortWithBoardRestore: s.selectPortWithBoardRestore,
    }))
  );
  const { availablePorts, connection } = useDeviceStore(
    useShallow((s) => ({
      availablePorts: s.availablePorts,
      connection: s.connection,
    }))
  );
  const [envDraft, setEnvDraft] = useState(boardConfig.environment);
  const [esp32OptionsOpen, setEsp32OptionsOpen] = useState(false);

  useEffect(() => {
    setEnvDraft(boardConfig.environment);
  }, [boardConfig.environment]);

  const commitEnvironment = () => {
    const trimmed = envDraft.trim();
    if (trimmed && trimmed !== boardConfig.environment) {
      setBoardConfig({ environment: trimmed });
    } else {
      setEnvDraft(boardConfig.environment);
    }
  };
  const selectedPort = availablePorts.some((port) => port.port === connection.port)
    ? connection.port
    : availablePorts.some((port) => port.port === boardConfig.port)
      ? boardConfig.port
      : '';

  const handleBoardChange = (boardName: string) => {
    const selected = BOARD_DEFINITIONS.find((b) => b.name === boardName);
    if (selected) {
      setBoardConfig({
        board: selected.name,
        platform: selected.platform,
        framework: selected.framework,
        environment: selected.env,
      });
      notificationService.success(`Switched target board to ${selected.name}`);
      void useToolchainStore.getState().checkToolchain(selected.env).then((tc) => {
        if (tc && (!tc.ready || tc.frameworkInstalled === false)) {
          notificationService.warning(
            `${selected.platform} compiler/framework is not installed yet — click Setup to pre-install.`
          );
          useAppStore.getState().setSetupModalOpen(true);
        }
      });
    }
  };

  return (
    <div className="sidebar-panel-shell">
      <SidebarViewHeader title="BOARD MANAGER" badge={boardConfig.environment || 'Unselected'} />
      <div className="sidebar-panel-scroll" style={{ padding: '12px', gap: '14px' }}>
      <div className="sidebar-card" style={{ gap: '6px' }}>
        <div className="sidebar-card-title">
          <Cpu size={14} style={{ color: boardConfig.board ? 'var(--accent-bright)' : 'var(--text-muted)' }} />
          <span>{boardConfig.board || 'No board selected'}</span>
        </div>
        <div className="sidebar-kv-list">
          <div className="sidebar-kv-row">
            <span>Platform</span>
            <strong>{boardConfig.platform || 'Not selected'}</strong>
          </div>
          <div className="sidebar-kv-row">
            <span>Port &amp; Baud</span>
            <strong>{selectedPort || 'Auto'} · {boardConfig.uploadSpeed}</strong>
          </div>
        </div>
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
            <option value="" disabled>
              Select a target board...
            </option>
            {BOARD_DEFINITIONS.map((b) => (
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
          <input type="text" readOnly value={boardConfig.platform} placeholder="Select a board..." style={{ width: '100%', opacity: 0.85 }} />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
            Framework
          </label>
          <input type="text" readOnly value={boardConfig.framework} placeholder="Select a board..." style={{ width: '100%', opacity: 0.85 }} />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
            Environment
          </label>
          <input
            type="text"
            value={envDraft}
            onChange={(e) => setEnvDraft(e.target.value)}
            onBlur={commitEnvironment}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitEnvironment();
                e.currentTarget.blur();
              }
            }}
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
            {PROGRAMMER_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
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
            {UPLOAD_SPEED_OPTIONS.map((s) => (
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
              const nextPort = e.target.value;
              const { restoredBoard } = selectPortWithBoardRestore(nextPort);
              if (restoredBoard) {
                notificationService.info(`Auto-selected ${restoredBoard} for ${nextPort}`);
              }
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
          padding: '8px 10px',
          backgroundColor: 'color-mix(in srgb, var(--success) 10%, transparent)',
          border: '1px solid color-mix(in srgb, var(--success) 32%, transparent)',
          borderRadius: 'var(--radius-small)',
          fontSize: '11px',
          color: 'var(--success)',
        }}
      >
        <CheckCircle2 size={14} />
        <span>Hardware toolchain synchronized with active project configuration</span>
      </div>

      {/* ESP32 CPU, Flash, Partition, PSRAM, JTAG & Zigbee Options */}
      <div style={{ borderTop: '1px solid var(--border-secondary)', paddingTop: '10px' }}>
        <button
          type="button"
          onClick={() => setEsp32OptionsOpen((prev) => !prev)}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '11px',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            padding: '2px 0',
          }}
        >
          <span>ESP32 EXECUTION, FLASH &amp; MEMORY OPTIONS</span>
          {esp32OptionsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        {esp32OptionsOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
            {(
              [
                ['CPU Frequency', 'cpuFreq', CPU_FREQ_OPTIONS],
                ['Core Debug Level', 'coreDebugLevel', CORE_DEBUG_LEVEL_OPTIONS],
                ['Events Run On', 'eventsRunOn', CORE_AFFINITY_OPTIONS],
                ['Arduino Runs On', 'arduinoRunsOn', CORE_AFFINITY_OPTIONS],
                ['Flash Frequency', 'flashFreq', FLASH_FREQ_OPTIONS],
                ['Flash Mode', 'flashMode', FLASH_MODE_OPTIONS],
                ['Flash Size', 'flashSize', FLASH_SIZE_OPTIONS],
                ['Erase All Flash Before Upload', 'eraseAllFlash', ERASE_FLASH_OPTIONS],
                ['Partition Scheme', 'partitionScheme', PARTITION_SCHEME_OPTIONS],
                ['PSRAM', 'psram', PSRAM_OPTIONS],
                ['JTAG Adapter', 'jtagAdapter', JTAG_ADAPTER_OPTIONS],
                ['Zigbee Mode', 'zigbeeMode', ZIGBEE_MODE_OPTIONS],
              ] as const
            ).map(([label, field, options]) => (
              <div key={field}>
                <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                  {label}
                </label>
                <select
                  value={(boardConfig[field] as string) || DEFAULT_ESP32_TOOL_OPTIONS[field]}
                  onChange={(e) => setBoardConfig({ [field]: e.target.value })}
                  style={{ width: '100%' }}
                >
                  {options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
    </div>
  );
};
