import React from 'react';
import { RadioTower, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { useDeviceStore } from '../../stores/deviceStore';
import { useProjectStore } from '../../stores/projectStore';
import { Button } from '../common/Button';
import { notificationService } from '../../services/notificationService';

export const DeviceView: React.FC = () => {
  const { availablePorts, connection, scanPorts, connect, disconnect, setBaudRate } = useDeviceStore();
  const { boardConfig, setBoardConfig } = useProjectStore();

  const handleSelectPort = (port: string) => {
    setBoardConfig({ port });
    connect(port, connection.baudRate);
    notificationService.success(`Connected to device on ${port}`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '12px', gap: '14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <RadioTower size={16} color="var(--accent-primary)" />
          <span className="text-sidebar-heading">CONNECTED DEVICES</span>
        </div>
        <Button size="sm" variant="ghost" onClick={scanPorts} title="Rescan Ports">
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
              style={{
                padding: '10px',
                backgroundColor: isTarget ? 'rgba(0, 122, 204, 0.15)' : 'var(--bg-main)',
                border: isTarget ? '1px solid var(--accent-primary)' : '1px solid var(--border-secondary)',
                borderRadius: 'var(--radius-small)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
                  {p.port}
                </span>
                {isTarget ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--accent-primary)' }}>
                    <CheckCircle2 size={12} /> Active Port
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
