import React from 'react';
import { RadioTower, RefreshCw, CheckCircle2 } from 'lucide-react';
import { useDeviceStore } from '../../stores/deviceStore';
import { useProjectStore } from '../../stores/projectStore';
import { Button } from '../common/Button';
import { notificationService } from '../../services/notificationService';

export const DeviceView: React.FC = () => {
  const { availablePorts, connection, isConnecting, scanPorts, connect } = useDeviceStore();
  const { boardConfig, setBoardConfig } = useProjectStore();

  const handleSelectPort = async (port: string) => {
    if (isConnecting) return;
    if (connection.isConnected && connection.port === port) return;
    setBoardConfig({ port });
    const result = await connect(port, connection.baudRate);
    if (result.success) {
      notificationService.success(`Connected to device on ${port}`);
    } else {
      notificationService.error(result.error || `Could not connect to ${port}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '12px', gap: '14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <RadioTower size={16} color="var(--accent-primary)" />
          <span className="text-sidebar-heading">CONNECTED DEVICES</span>
        </div>
        <Button size="sm" variant="ghost" onClick={() => scanPorts()} title="Rescan Ports">
          <RefreshCw size={12} />
        </Button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {availablePorts.map((p) => {
          const isTarget = boardConfig.port === p.port;
          return (
            <div
              key={p.port}
              onClick={() => handleSelectPort(p.port)}
              aria-disabled={isConnecting}
              style={{
                padding: '10px',
                backgroundColor: isTarget ? 'rgba(0, 122, 204, 0.15)' : 'var(--bg-main)',
                border: isTarget ? '1px solid var(--accent-primary)' : '1px solid var(--border-secondary)',
                borderRadius: 'var(--radius-small)',
                cursor: isConnecting ? 'wait' : 'pointer',
                opacity: isConnecting ? 0.65 : 1,
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
                  {p.port}
                </span>
                {connection.isConnected && connection.port === p.port ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--accent-primary)' }}>
                    <CheckCircle2 size={12} /> Connected
                  </span>
                ) : isTarget ? (
                  <span style={{ fontSize: '11px', color: 'var(--accent-primary)' }}>
                    Selected
                  </span>
                ) : (
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Available</span>
                )}
              </div>

              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                {p.description || p.manufacturer}
              </div>

              <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                Baud Rate: {connection.baudRate} bps
              </div>
            </div>
          );
        })}
        {availablePorts.length === 0 && (
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            No serial ports detected. Connect a board and rescan.
          </div>
        )}
      </div>

      <div
        style={{
          marginTop: 'auto',
          padding: '10px',
          backgroundColor: 'var(--bg-main)',
          border: '1px solid var(--border-secondary)',
          borderRadius: 'var(--radius-small)',
          fontSize: '11px',
          color: 'var(--text-secondary)',
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: '4px', color: 'var(--text-primary)' }}>
          Active Target:
        </div>
        <div>Board: {boardConfig.board}</div>
        <div>Framework: {boardConfig.framework}</div>
        <div>Environment: {boardConfig.environment}</div>
      </div>
    </div>
  );
};
