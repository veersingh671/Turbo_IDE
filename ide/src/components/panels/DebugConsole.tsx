import React, { useState } from 'react';
import { Bug, Play, StepForward, ArrowDown, Square } from 'lucide-react';
import { Button } from '../common/Button';
import { IconButton } from '../common/IconButton';
import { notificationService } from '../../services/notificationService';

export const DebugConsole: React.FC = () => {
  const [debugLogs, setDebugLogs] = useState<string[]>([
    '[GDB] GNU gdb (GDB) 9.2 - target xtensa-esp32-elf',
    '[OpenOCD] Listening on port 3333 for gdb connections',
    '[Target] Hardware breakpoints: 2, Data watchpoints: 2',
    '[Debugger] Target halted at main() in src/main.cpp:5',
  ]);

  const handleStepOver = () => {
    setDebugLogs((prev) => [...prev, '[GDB] Step over: Next statement at line 7']);
    notificationService.info('Debugger: Step Over executed');
  };

  const handleContinue = () => {
    setDebugLogs((prev) => [...prev, '[GDB] Continuing target execution...']);
    notificationService.success('Debugger: Resumed');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '8px' }}>
      {/* Debug toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          paddingBottom: '6px',
          borderBottom: '1px solid var(--border-secondary)',
          marginBottom: '6px',
        }}
      >
        <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600 }}>
          GDB DEBUGGER
        </span>
        <div style={{ display: 'flex', gap: '4px' }}>
          <Button size="sm" variant="primary" icon={<Play size={12} />} onClick={handleContinue}>
            Continue
          </Button>
          <Button size="sm" variant="secondary" icon={<StepForward size={12} />} onClick={handleStepOver}>
            Step Over
          </Button>
        </div>
      </div>

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          fontFamily: 'var(--font-code)',
          fontSize: '11px',
          color: 'var(--text-primary)',
          lineHeight: '1.4',
        }}
      >
        {debugLogs.map((l, idx) => (
          <div key={idx}>{l}</div>
        ))}
      </div>
    </div>
  );
};
