import React from 'react';
import { TurboIdeLogo } from '../common/BrandLogo';

export const StartupScreen: React.FC = () => (
  <main className="startup-screen" aria-label="Starting Turbo IDE">
    <div className="startup-aurora startup-aurora-a" aria-hidden="true" />
    <div className="startup-aurora startup-aurora-b" aria-hidden="true" />
    <div className="startup-orbit startup-orbit-one" aria-hidden="true" />
    <div className="startup-orbit startup-orbit-two" aria-hidden="true" />
    <section className="startup-card">
      <div className="startup-logo-wrap">
        <span className="startup-logo-ring" aria-hidden="true" />
        <TurboIdeLogo size={64} className="startup-logo" />
      </div>
      <p className="startup-kicker">EMBEDDED WORKSPACE</p>
      <h1 className="startup-title">Turbo IDE</h1>
      <div className="startup-loading" aria-label="Loading application">
        <span />
      </div>
      <p className="startup-status">Initializing toolchain…</p>
    </section>
    <footer className="startup-footer">ESP32 · STM32 · RP2040 · Arduino</footer>
  </main>
);
