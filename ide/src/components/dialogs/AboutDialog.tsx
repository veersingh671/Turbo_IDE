import React from 'react';
import { useAppStore } from '../../stores/appStore';
import { Button } from '../common/Button';
import { TurboIdeLogo } from '../common/BrandLogo';

export const AboutDialog: React.FC = () => {
  const aboutModalOpen = useAppStore((s) => s.aboutModalOpen);
  const setAboutModalOpen = useAppStore((s) => s.setAboutModalOpen);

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
          width: '480px',
          maxWidth: 'calc(100vw - 24px)',
          maxHeight: '90vh',
          overflowY: 'auto',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-medium)',
          boxShadow: '0 12px 40px rgba(0, 0, 0, 0.6)',
          padding: '28px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: '14px',
        }}
        onClick={(e) => e.stopPropagation()}
        className="animate-fadeIn"
      >
        <div
          style={{
            width: '72px',
            height: '72px',
            borderRadius: '20px',
            background: 'linear-gradient(145deg, color-mix(in srgb, var(--accent-bright) 18%, var(--bg-panel)), var(--bg-main))',
            border: '1px solid color-mix(in srgb, var(--accent-bright) 38%, transparent)',
            boxShadow: '0 10px 30px var(--accent-glow)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <TurboIdeLogo size={54} />
        </div>

        <h3 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)' }}>
          Turbo IDE
        </h3>
        <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
          Universal embedded systems development workspace for boards, firmware, tools, debugging, and hardware analysis.
        </p>

        <div
          style={{
            width: '100%',
            backgroundColor: 'var(--bg-main)',
            border: '1px solid var(--border-secondary)',
            borderRadius: 'var(--radius-small)',
            padding: '14px',
            fontSize: '12.5px',
            lineHeight: '1.5',
            color: 'var(--text-secondary)',
            textAlign: 'left',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div><strong style={{ color: 'var(--text-primary)' }}>Version:</strong> 1.2.1</div>
          <div><strong style={{ color: 'var(--text-primary)' }}>Supported Targets:</strong> ESP32, Arduino / AVR, STM32, RP2040</div>
          <div><strong style={{ color: 'var(--text-primary)' }}>Workspace Tools:</strong> Build, Flash, Serial Monitor &amp; Plotter, Debugger</div>
        </div>

        <Button variant="primary" style={{ width: '100%', marginTop: '10px', height: '36px', fontSize: '13.5px' }} onClick={() => setAboutModalOpen(false)}>
          Close
        </Button>
      </div>
    </div>
  );
};
