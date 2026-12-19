import React, { useState } from 'react';
import { Search, CheckCircle, Download } from 'lucide-react';
import { Button } from '../common/Button';
import { notificationService } from '../../services/notificationService';
import { SidebarViewHeader } from '../common/SidebarViewHeader';

interface ExtensionItem {
  id: string;
  name: string;
  publisher: string;
  description: string;
  version: string;
  downloads: string;
  installed: boolean;
}

const EXTENSIONS: ExtensionItem[] = [
  {
    id: 'c-cpp-tools',
    name: 'C/C++ IntelliSense & Tools',
    publisher: 'Microsoft',
    description: 'C/C++ language support, debugging with GDB, and code navigation.',
    version: '1.20.5',
    downloads: '58M',
    installed: true,
  },
  {
    id: 'turboflow-engine',
    name: 'TurboFlow Embedded Workflow Engine',
    publisher: 'Turbo IDE',
    description: 'High-speed reactive embedded development system with Turbo IDE multi-core compiler toolchain.',
    version: '2.4.0',
    downloads: '4.8M',
    installed: true,
  },
  {
    id: 'turbo-ai-suite',
    name: 'Turbo IDE AI CLI Suite (Claude, Copilot & Antigravity)',
    publisher: 'Turbo IDE',
    description: 'Direct deep integration for Claude Code, GitHub Copilot CLI, and Antigravity AI agents.',
    version: '1.5.0',
    downloads: '1.2M',
    installed: true,
  },
  {
    id: 'esp-idf',
    name: 'Espressif IDF Extension',
    publisher: 'Espressif',
    description: 'Official extension for developing ESP32 SoC firmware with FreeRTOS.',
    version: '1.8.1',
    downloads: '850K',
    installed: false,
  },
  {
    id: 'arm-none-eabi',
    name: 'ARM Cortex Embedded Debugger',
    publisher: 'marus25',
    description: 'GDB debugging support for ARM Cortex-M microcontrollers (STM32, NXP).',
    version: '1.7.0',
    downloads: '1.4M',
    installed: false,
  },
];

const EXTENSION_STORAGE_KEY = 'turbo-ide-extensions-v1';

function loadSavedExtensions(): ExtensionItem[] {
  try {
    const raw = localStorage.getItem(EXTENSION_STORAGE_KEY);
    if (!raw) return EXTENSIONS;
    const saved = JSON.parse(raw) as Record<string, boolean>;
    return EXTENSIONS.map((item) =>
      typeof saved[item.id] === 'boolean' ? { ...item, installed: saved[item.id] } : item
    );
  } catch {
    return EXTENSIONS;
  }
}

export const ExtensionManager: React.FC = () => {
  const [list, setList] = useState<ExtensionItem[]>(loadSavedExtensions);
  const [query, setQuery] = useState('');

  const toggleInstall = (id: string) => {
    setList((prev) => {
      const updated = prev.map((item) => {
        if (item.id === id) {
          const next = !item.installed;
          notificationService.info(
            `${next ? 'Enabled' : 'Disabled'} extension ${item.name}`
          );
          return { ...item, installed: next };
        }
        return item;
      });
      try {
        const stateMap: Record<string, boolean> = {};
        updated.forEach((item) => {
          stateMap[item.id] = item.installed;
        });
        localStorage.setItem(EXTENSION_STORAGE_KEY, JSON.stringify(stateMap));
      } catch {}
      return updated;
    });
  };

  const filtered = list.filter((ext) =>
    ext.name.toLowerCase().includes(query.toLowerCase()) ||
    ext.description.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="sidebar-panel-shell">
      <SidebarViewHeader title="EXTENSIONS" badge={list.filter((e) => e.installed).length} />

      <div style={{ padding: '10px 12px 6px' }}>
        <div style={{ position: 'relative' }}>
          <input
            type="text"
            placeholder="Search Extensions in Marketplace..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ width: '100%', paddingLeft: '26px', height: '28px', fontSize: '12.5px' }}
          />
          <Search
            size={13}
            color="var(--text-muted)"
            style={{ position: 'absolute', left: '8px', top: '7px' }}
          />
        </div>
      </div>

      <div className="sidebar-panel-scroll" style={{ padding: '6px 12px 12px', gap: '8px' }}>
        {filtered.map((ext) => (
          <div
            key={ext.id}
            style={{
              padding: '8px',
              backgroundColor: 'var(--bg-main)',
              border: '1px solid var(--border-secondary)',
              borderRadius: 'var(--radius-small)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)', minWidth: 0 }}>
                {ext.name}
              </span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', flexShrink: 0 }}>v{ext.version}</span>
            </div>

            <p style={{ fontSize: '11px', color: 'var(--text-secondary)', lineHeight: '1.3' }}>
              {ext.description}
            </p>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
              <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                {ext.publisher} • {ext.downloads} installs
              </span>

              {ext.installed ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '3px',
                      fontSize: '11px',
                      color: 'var(--success)',
                    }}
                  >
                    <CheckCircle size={12} /> Installed
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => toggleInstall(ext.id)}>
                    Disable
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Download size={12} />}
                  onClick={() => toggleInstall(ext.id)}
                >
                  Install
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
