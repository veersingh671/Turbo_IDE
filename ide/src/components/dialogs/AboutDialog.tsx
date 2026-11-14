import React from 'react';
import { useAppStore } from '../../stores/appStore';
import { Cpu, X } from 'lucide-react';
import { Button } from '../common/Button';

export const AboutDialog: React.FC = () => {
  const { aboutModalOpen, setAboutModalOpen } = useAppStore();

  if (!aboutModalOpen) return null;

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
      onClick={() => setAboutModalOpen(false)}
    >
      <div
        style={{
          width: '420px',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-medium)',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: '12px',
        }}
        onClick={(e) => e.stopPropagation()}
        className="animate-fadeIn"
      >
        <div
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            backgroundColor: 'rgba(0, 122, 204, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Cpu size={28} color="var(--accent-primary)" />
        </div>

        <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)' }}>
          Aether Studio
        </h3>
        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
          Next-Generation Embedded Systems Development Environment powered by the AetherFlow Reactive Workflow and AetherForge High-Performance Multi-Core Compiler Engine.
        </p>

        <div
          style={{
            width: '100%',
            backgroundColor: 'var(--bg-main)',
            border: '1px solid var(--border-secondary)',
            borderRadius: 'var(--radius-small)',
            padding: '10px',
            fontSize: '11px',
            color: 'var(--text-muted)',
            textAlign: 'left',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          <div>Version: 2.4.0-enterprise</div>
          <div>Workflow Engine: AetherFlow Real-Time Architecture</div>
          <div>Compiler & Toolchain: AetherForge Multi-Core Turbo Compiler</div>
          <div>Frontend: React 18 + TypeScript + Monaco Editor (Real-Time HMR)</div>
          <div>Desktop Runtime: Electron 33 + Hardware IPC Bridge</div>
          <div>AI Agents & CLI: Claude Code, GitHub Copilot, Antigravity Integrated</div>
        </div>

        <Button variant="primary" style={{ width: '100%', marginTop: '8px' }} onClick={() => setAboutModalOpen(false)}>
          Close
        </Button>
      </div>
    </div>
  );
};
