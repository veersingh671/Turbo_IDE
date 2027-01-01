import React, { useState, useEffect } from 'react';
import { X, Upload, Cpu, RefreshCw, Sliders } from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { notificationService } from '../../services/notificationService';
import { Button } from '../common/Button';
import {
  BOARD_DEFINITIONS,
  DEFAULT_ESP32_TOOL_OPTIONS,
  ERASE_FLASH_OPTIONS,
  FLASH_FREQ_OPTIONS,
  FLASH_MODE_OPTIONS,
  FLASH_SIZE_OPTIONS,
  PARTITION_SCHEME_OPTIONS,
  PROGRAMMER_OPTIONS,
  UPLOAD_SPEED_OPTIONS,
  getBoardToolDefaults,
} from '../../constants/esp32Tools';

export const ConfigureUploadDialog: React.FC = () => {
  const {
    configureUploadModalOpen,
    setConfigureUploadModalOpen,
  } = useAppStore();
  const { boardConfig, setBoardConfig, startUpload } = useProjectStore();
  const { availablePorts, connection, scanPorts, setPort } = useDeviceStore();

  const [selectedBoard, setSelectedBoard] = useState(boardConfig.board);
  const [selectedPort, setSelectedPort] = useState(connection.port || boardConfig.port);
  const [uploadSpeed, setUploadSpeed] = useState(boardConfig.uploadSpeed || 921600);
  const [uploadProtocol, setUploadProtocol] = useState(boardConfig.uploadProtocol || 'esptool');
  const [flashMode, setFlashMode] = useState(boardConfig.flashMode || DEFAULT_ESP32_TOOL_OPTIONS.flashMode);
  const [flashFreq, setFlashFreq] = useState(boardConfig.flashFreq || DEFAULT_ESP32_TOOL_OPTIONS.flashFreq);
  const [flashSize, setFlashSize] = useState(boardConfig.flashSize || DEFAULT_ESP32_TOOL_OPTIONS.flashSize);
  const [partitionScheme, setPartitionScheme] = useState(
    boardConfig.partitionScheme || DEFAULT_ESP32_TOOL_OPTIONS.partitionScheme
  );
  const [eraseAllFlash, setEraseAllFlash] = useState<'Disabled' | 'Enabled'>(
    boardConfig.eraseAllFlash || DEFAULT_ESP32_TOOL_OPTIONS.eraseAllFlash
  );
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    if (!configureUploadModalOpen) return;
    setSelectedBoard(boardConfig.board);
    setSelectedPort(connection.port || boardConfig.port);
    setUploadSpeed(boardConfig.uploadSpeed || 921600);
    setUploadProtocol(boardConfig.uploadProtocol || 'esptool');
    setFlashMode(boardConfig.flashMode || DEFAULT_ESP32_TOOL_OPTIONS.flashMode);
    setFlashFreq(boardConfig.flashFreq || DEFAULT_ESP32_TOOL_OPTIONS.flashFreq);
    setFlashSize(boardConfig.flashSize || DEFAULT_ESP32_TOOL_OPTIONS.flashSize);
    setPartitionScheme(boardConfig.partitionScheme || DEFAULT_ESP32_TOOL_OPTIONS.partitionScheme);
    setEraseAllFlash(boardConfig.eraseAllFlash || DEFAULT_ESP32_TOOL_OPTIONS.eraseAllFlash);
  }, [configureUploadModalOpen, boardConfig, connection.port]);

  if (!configureUploadModalOpen) return null;

  const handleBoardSelectionChange = (boardName: string) => {
    setSelectedBoard(boardName);
    const boardDef = BOARD_DEFINITIONS.find((b) => b.name === boardName);
    if (!boardDef) return;
    const defaults = getBoardToolDefaults(boardDef.env);
    if (defaults.uploadSpeed) setUploadSpeed(defaults.uploadSpeed);
    if (defaults.uploadProtocol) setUploadProtocol(defaults.uploadProtocol);
    if (defaults.flashMode) setFlashMode(defaults.flashMode);
    if (defaults.flashFreq) setFlashFreq(defaults.flashFreq);
    if (defaults.flashSize) setFlashSize(defaults.flashSize);
    if (defaults.partitionScheme) setPartitionScheme(defaults.partitionScheme);
    if (defaults.eraseAllFlash) setEraseAllFlash(defaults.eraseAllFlash);
  };

  const applySelection = () => {
    const boardDef = BOARD_DEFINITIONS.find((b) => b.name === selectedBoard);
    const defaults = boardDef ? getBoardToolDefaults(boardDef.env) : {};
    if (selectedPort) {
      setPort(selectedPort);
    }
    setBoardConfig({
      ...(boardDef
        ? {
            board: boardDef.name,
            platform: boardDef.platform,
            framework: boardDef.framework,
            environment: boardDef.env,
            ...defaults,
          }
        : {}),
      port: selectedPort,
      uploadSpeed,
      uploadProtocol,
      flashMode,
      flashFreq,
      flashSize,
      partitionScheme,
      eraseAllFlash,
    });
  };

  const handleApplyOnly = () => {
    applySelection();
    setConfigureUploadModalOpen(false);
    notificationService.success('Upload & hardware configuration saved');
  };

  const handleApplyAndUpload = () => {
    if (!selectedBoard && !boardConfig.environment) {
      notificationService.warning('Please select a target board first.');
      return;
    }
    applySelection();
    setConfigureUploadModalOpen(false);
    void startUpload();
  };

  const handleRescan = async () => {
    setScanning(true);
    try {
      const ports = await scanPorts();
      if (!selectedPort && ports.length > 0) {
        setSelectedPort(ports[0].port);
      }
    } finally {
      setScanning(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.58)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
      onClick={() => setConfigureUploadModalOpen(false)}
    >
      <div
        className="animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(540px, calc(100vw - 32px))',
          maxHeight: 'calc(100vh - 32px)',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: '10px',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-primary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sliders size={16} color="var(--accent-primary)" />
            <span style={{ fontSize: '14px', fontWeight: 600 }}>Configure &amp; Upload Firmware</span>
          </div>
          <button
            type="button"
            onClick={() => setConfigureUploadModalOpen(false)}
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="settings-grid">
            <div className="settings-field">
              <label className="settings-field-label" htmlFor="cfg-upload-board">
                <Cpu size={12} style={{ display: 'inline', marginRight: '5px' }} />
                Target Board
              </label>
              <select
                id="cfg-upload-board"
                value={selectedBoard}
                onChange={(e) => handleBoardSelectionChange(e.target.value)}
              >
                <option value="" disabled>
                  Select target board...
                </option>
                {BOARD_DEFINITIONS.map((b) => (
                  <option key={b.name} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="settings-field">
              <label className="settings-field-label" htmlFor="cfg-upload-port">
                Serial Port
              </label>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <select
                  id="cfg-upload-port"
                  value={selectedPort}
                  onChange={(e) => setSelectedPort(e.target.value)}
                  style={{ flex: 1 }}
                >
                  <option value="">
                    {availablePorts.length > 0 ? 'Auto-detect USB port' : 'No serial ports detected'}
                  </option>
                  {availablePorts.map((p) => (
                    <option key={p.port} value={p.port}>
                      {p.port} {p.description ? `- ${p.description}` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleRescan()}
                  title="Rescan serial ports"
                  className="settings-inline-btn"
                  style={{ height: '29px', padding: '0 8px' }}
                >
                  <RefreshCw size={13} className={scanning ? 'animate-spin' : ''} />
                </button>
              </div>
            </div>

            <div className="settings-field">
              <label className="settings-field-label" htmlFor="cfg-upload-speed">
                Upload Speed
              </label>
              <select
                id="cfg-upload-speed"
                value={String(uploadSpeed)}
                onChange={(e) => setUploadSpeed(Number(e.target.value))}
              >
                {UPLOAD_SPEED_OPTIONS.map((spd) => (
                  <option key={spd} value={spd}>
                    {spd} baud
                  </option>
                ))}
              </select>
            </div>

            <div className="settings-field">
              <label className="settings-field-label" htmlFor="cfg-upload-proto">
                Programmer / Protocol
              </label>
              <select
                id="cfg-upload-proto"
                value={uploadProtocol}
                onChange={(e) => setUploadProtocol(e.target.value)}
              >
                {PROGRAMMER_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="settings-field">
              <label className="settings-field-label" htmlFor="cfg-flash-mode">
                Flash Mode
              </label>
              <select
                id="cfg-flash-mode"
                value={flashMode}
                onChange={(e) => setFlashMode(e.target.value)}
              >
                {FLASH_MODE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="settings-field">
              <label className="settings-field-label" htmlFor="cfg-flash-freq">
                Flash Frequency
              </label>
              <select
                id="cfg-flash-freq"
                value={flashFreq}
                onChange={(e) => setFlashFreq(e.target.value)}
              >
                {FLASH_FREQ_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="settings-field">
              <label className="settings-field-label" htmlFor="cfg-flash-size">
                Flash Size
              </label>
              <select
                id="cfg-flash-size"
                value={flashSize}
                onChange={(e) => setFlashSize(e.target.value)}
              >
                {FLASH_SIZE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="settings-field">
              <label className="settings-field-label" htmlFor="cfg-erase-flash">
                Erase All Flash Before Upload
              </label>
              <select
                id="cfg-erase-flash"
                value={eraseAllFlash}
                onChange={(e) => setEraseAllFlash(e.target.value as 'Disabled' | 'Enabled')}
              >
                {ERASE_FLASH_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="settings-field">
            <label className="settings-field-label" htmlFor="cfg-partition">
              Partition Scheme
            </label>
            <select
              id="cfg-partition"
              value={partitionScheme}
              onChange={(e) => setPartitionScheme(e.target.value)}
            >
              {PARTITION_SCHEME_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '8px',
            padding: '10px 16px',
            borderTop: '1px solid var(--border-primary)',
          }}
        >
          <Button variant="secondary" onClick={() => setConfigureUploadModalOpen(false)}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={handleApplyOnly}>
            Save Config
          </Button>
          <Button variant="primary" icon={<Upload size={14} />} onClick={handleApplyAndUpload}>
            Save &amp; Upload
          </Button>
        </div>
      </div>
    </div>
  );
};
