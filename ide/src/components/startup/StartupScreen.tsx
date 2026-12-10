import React from 'react';
import { CircuitForgeLogo } from '../common/BrandLogo';

export const StartupScreen: React.FC = () => (
  <main className="startup-screen" aria-label="Starting CircuitForge">
    <div className="startup-orbit startup-orbit-one" />
    <div className="startup-orbit startup-orbit-two" />
    <section className="startup-card">
      <div className="startup-logo-wrap">
        <CircuitForgeLogo size={62} className="startup-logo" />
      </div>
      <p className="startup-kicker">EMBEDDED DEVELOPMENT WORKSPACE</p>
      <h1>CircuitForge</h1>
      <p className="startup-tagline">Build, flash, and understand what your hardware is doing.</p>
      <div className="startup-loading" aria-label="Loading application">
        <span />
      </div>
      <p className="startup-status">Preparing your workspace…</p>
    </section>
    <footer className="startup-footer">Arduino · ESP32 · PlatformIO</footer>
  </main>
);
