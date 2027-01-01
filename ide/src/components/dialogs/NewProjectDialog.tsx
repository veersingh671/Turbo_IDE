import React, { useState } from 'react';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { Button } from '../common/Button';
import { FolderGit2, X } from 'lucide-react';
import { notificationService } from '../../services/notificationService';

export const NewProjectDialog: React.FC = () => {
  const newProjectModalOpen = useAppStore((s) => s.newProjectModalOpen);
  const setNewProjectModalOpen = useAppStore((s) => s.setNewProjectModalOpen);
  const createNewProject = useProjectStore((s) => s.createNewProject);
  const openFileFromDisk = useEditorStore((s) => s.openFileFromDisk);
  const [name, setName] = useState('My_ESP32_Firmware');
  const [board, setBoard] = useState('esp32dev');
  const [framework, setFramework] = useState('Arduino');
  const [template, setTemplate] = useState('blank');
  const [isCreating, setIsCreating] = useState(false);

  if (!newProjectModalOpen) return null;

  const trimmedName = name.trim();

  const handleCreate = async () => {
    if (!trimmedName) {
      notificationService.warning('Please enter a project name');
      return;
    }
    setIsCreating(true);
    try {
      const res = await createNewProject({ name: trimmedName, board, framework, template });
      if (res && res.success) {
        notificationService.success(`Created project "${res.name}" for ${res.board}!`);
        await openFileFromDisk('src/main.cpp');
        setNewProjectModalOpen(false);
      } else {
        notificationService.error(res?.error || 'Failed to create project');
      }
    } catch (e: any) {
      notificationService.error(e.message);
    } finally {
      setIsCreating(false);
    }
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
          width: '520px',
          maxWidth: 'calc(100vw - 24px)',
          maxHeight: '90vh',
          overflowY: 'auto',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-medium)',
          boxShadow: '0 12px 40px rgba(0, 0, 0, 0.6)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
        }}
        onClick={(e) => e.stopPropagation()}
        className="animate-fadeIn"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FolderGit2 size={22} color="var(--accent-primary)" />
            <span style={{ fontSize: '18px', fontWeight: 700 }}>Create Embedded Project</span>
          </div>
          <button onClick={() => setNewProjectModalOpen(false)} style={{ color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}>
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Project Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{ width: '100%', height: '32px', fontSize: '13.5px' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Microcontroller Board
            </label>
            <select value={board} onChange={(e) => setBoard(e.target.value)} style={{ width: '100%', height: '32px', fontSize: '13.5px' }}>
              <option value="esp32dev">ESP32 Dev Module (Espressif)</option>
              <option value="esp32-s3-devkitc-1">ESP32-S3 DevKitC-1</option>
              <option value="nodemcu32s">NodeMCU-32S (ESP32)</option>
              <option value="esp32c3">ESP32-C3 DevKitM-1</option>
              <option value="waveshare-esp32-p4">Waveshare ESP32-P4 (NANO / WIFI6 / PoE-ETH)</option>
              <option value="nodemcuv2">NodeMCU ESP8266 (ESP-12E)</option>
              <option value="uno">Arduino Uno (ATmega328P)</option>
              <option value="nanoatmega328">Arduino Nano (ATmega328P)</option>
              <option value="megaatmega2560">Arduino Mega 2560</option>
              <option value="pico">Raspberry Pi Pico (RP2040)</option>
              <option value="nanorp2040connect">Arduino Nano RP2040 Connect</option>
              <option value="bluepill_f103c8">STM32 BluePill (F103C8)</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Development Framework
            </label>
            <select value={framework} onChange={(e) => setFramework(e.target.value)} style={{ width: '100%', height: '32px', fontSize: '13.5px' }}>
              <option value="Arduino">Arduino Core Framework</option>
              <option value="ESP-IDF">Espressif IoT Development Framework (ESP-IDF)</option>
              <option value="Baremetal">Bare-metal CMSIS / LLVM</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Starter Template
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
              {[
                ['blank', 'Blank Project'],
                ['blink', 'LED Blink'],
                ['serial', 'Serial Console'],
                ['rtos', 'Dual-Core RTOS'],
                ['sensor', 'Sensor Telemetry'],
                ['wifi', 'Wi-Fi / HTTP'],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTemplate(value)}
                  style={{
                    padding: '10px',
                    textAlign: 'left',
                    borderRadius: 'var(--radius-small)',
                    border: template === value ? '1px solid var(--accent-primary)' : '1px solid var(--border-primary)',
                    backgroundColor: template === value ? 'color-mix(in srgb, var(--accent-bright) 14%, var(--bg-main))' : 'var(--bg-main)',
                    color: 'var(--text-primary)',
                    fontSize: '12.5px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '10px', marginTop: '8px' }}>
          <Button variant="secondary" disabled={isCreating} onClick={() => setNewProjectModalOpen(false)} style={{ height: '34px', fontSize: '13px' }}>
            Cancel
          </Button>
          <Button variant="primary" loading={isCreating} disabled={!trimmedName || isCreating} onClick={handleCreate} style={{ height: '34px', fontSize: '13px' }}>
            Create Project
          </Button>
        </div>
      </div>
    </div>
  );
};
