import React, { useState } from 'react';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { Button } from '../common/Button';
import { FolderGit2, X } from 'lucide-react';
import { notificationService } from '../../services/notificationService';

export const NewProjectDialog: React.FC = () => {
  const { newProjectModalOpen, setNewProjectModalOpen } = useAppStore();
  const { setBoardConfig } = useProjectStore();
  const [name, setName] = useState('My_ESP32_Firmware');
  const [board, setBoard] = useState('ESP32 Dev Module');
  const [framework, setFramework] = useState('Arduino');

  if (!newProjectModalOpen) return null;

  const handleCreate = () => {
    setBoardConfig({ board, framework, environment: board.toLowerCase().replace(/[^a-z0-9]/g, '') });
    notificationService.success(`Created project "${name}" for ${board}`);
    setNewProjectModalOpen(false);
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
      onClick={() => setNewProjectModalOpen(false)}
    >
      <div
        style={{
          width: '460px',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-medium)',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6)',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
        onClick={(e) => e.stopPropagation()}
        className="animate-fadeIn"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FolderGit2 size={18} color="var(--accent-primary)" />
            <span style={{ fontSize: '16px', fontWeight: 600 }}>Create Embedded Project</span>
          </div>
          <button onClick={() => setNewProjectModalOpen(false)} style={{ color: 'var(--text-muted)' }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
              Project Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
              Microcontroller Board
            </label>
            <select value={board} onChange={(e) => setBoard(e.target.value)} style={{ width: '100%' }}>
              <option value="ESP32 Dev Module">ESP32 Dev Module (Espressif)</option>
              <option value="ESP32-S3 DevKitC-1">ESP32-S3 DevKitC-1</option>
              <option value="Arduino Uno">Arduino Uno (ATmega328P)</option>
              <option value="Arduino Nano RP2040 Connect">Arduino Nano RP2040 Connect</option>
              <option value="STM32 BluePill (F103C8)">STM32 BluePill (F103C8)</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
              Development Framework
            </label>
            <select value={framework} onChange={(e) => setFramework(e.target.value)} style={{ width: '100%' }}>
              <option value="Arduino">Arduino Core Framework</option>
              <option value="ESP-IDF">Espressif IoT Development Framework (ESP-IDF)</option>
              <option value="Baremetal">Bare-metal CMSIS / LLVM</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
          <Button variant="secondary" onClick={() => setNewProjectModalOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleCreate}>
            Create Project
          </Button>
        </div>
      </div>
    </div>
  );
};
