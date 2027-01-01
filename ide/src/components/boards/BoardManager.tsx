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
  getBoardToolDefaults,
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
  const selectedBoard = BOARD_DEFINITIONS.find(
    (b) => b.name === boardConfig.board || b.env === boardConfig.environment
  );
  const isEsp32Board =
    selectedBoard?.isEsp32 ??
    (/esp32|pioarduino/i.test(boardConfig.platform) ||
      /^(esp32|nodemcu-32s|esp32dev|waveshare[-_]?(?:esp32|p4))/i.test(boardConfig.environment));
  const [envDraft, setEnvDraft] = useState(boardConfig.environment);
  const [esp32OptionsOpen, setEsp32OptionsOpen] = useState(false);

  useEffect(() => {
    setEnvDraft(boardConfig.environment);
  }, [boardConfig.environment]);

  useEffect(() => {
    if (!isEsp32Board) {
      setEsp32OptionsOpen(false);
    }
  }, [isEsp32Board]);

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
      const boardDefaults = getBoardToolDefaults(selected.env);
      setBoardConfig({
        board: selected.name,
        platform: selected.platform,
        framework: selected.framework,
        environment: selected.env,
        ...boardDefaults,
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

      {/* Highlighted ESP32 Execution, Flash & Memory feature (ESP32 family only) */}
      {isEsp32Board && (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          padding: '10px',
          borderRadius: 'var(--radius-small)',
          background: 'linear-gradient(135deg, color-mix(in srgb, var(--accent-bright) 16%, var(--bg-main)) 0%, color-mix(in srgb, var(--accent-secondary) 10%, var(--bg-main)) 100%)',
          border: '1px solid color-mix(in srgb, var(--accent-bright) 55%, transparent)',
          boxShadow: '0 0 0 1px color-mix(in srgb, var(--accent-bright) 18%, transparent), 0 10px 24px -16px var(--accent-bright)',
        }}
      >
        <button
          type="button"
          onClick={() => setEsp32OptionsOpen((prev) => !prev)}
          style={{
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            padding: 0,
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '9px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--accent-bright)' }}>
                ESP32 Family
              </span>
              <span
                style={{
                  fontSize: '8px',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  padding: '1px 5px',
                  borderRadius: '999px',
                  background: 'color-mix(in srgb, var(--accent-bright) 22%, transparent)',
                  color: 'var(--accent-bright)',
                  border: '1px solid color-mix(in srgb, var(--accent-bright) 40%, transparent)',
                }}
              >
                ACTIVE
              </span>
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', fontSize: '9.5px', fontWeight: 600, color: 'var(--accent-bright)' }}>
              {esp32OptionsOpen ? 'Collapse' : 'Configure'}
              {esp32OptionsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </span>
          </span>

          <span style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '0.02em', color: 'var(--text-primary)' }}>
            Execution, Flash &amp; Memory
          </span>

          <span
            style={{
              display: 'flex',
              flexDirection: 'column',
              width: '100%',
              borderRadius: '5px',
              overflow: 'hidden',
              background: 'color-mix(in srgb, var(--bg-main) 55%, transparent)',
              border: '1px solid color-mix(in srgb, var(--accent-bright) 18%, var(--border-secondary))',
            }}
          >
            {(
              [
                ['Execution', boardConfig.cpuFreq || DEFAULT_ESP32_TOOL_OPTIONS.cpuFreq],
                [
                  'Flash',
                  `${boardConfig.flashSize || DEFAULT_ESP32_TOOL_OPTIONS.flashSize} · ${boardConfig.flashMode || DEFAULT_ESP32_TOOL_OPTIONS.flashMode}/${boardConfig.flashFreq || DEFAULT_ESP32_TOOL_OPTIONS.flashFreq}`,
                ],
                ['Memory', `PSRAM ${boardConfig.psram || DEFAULT_ESP32_TOOL_OPTIONS.psram}`],
              ] as const
            ).map(([label, value], index) => (
              <span
                key={label}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '4px 7px',
                  borderTop: index === 0 ? 'none' : '1px solid color-mix(in srgb, var(--accent-bright) 12%, var(--border-secondary))',
                }}
              >
                <span style={{ fontSize: '9px', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--accent-bright)', flexShrink: 0 }}>
                  {label}
                </span>
                <span
                  title={value}
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 500,
                    color: 'var(--text-primary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {value}
                </span>
              </span>
            ))}
          </span>
        </button>

        {esp32OptionsOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '8px', borderTop: '1px solid color-mix(in srgb, var(--accent-bright) 16%, var(--border-secondary))' }}>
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
      )}
      </div>
    </div>
  );
};
