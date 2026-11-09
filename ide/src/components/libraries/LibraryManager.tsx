import React, { useState } from 'react';
import { Search, Library, Check, Download, Trash2 } from 'lucide-react';
import { useProjectStore } from '../../stores/projectStore';
import { Button } from '../common/Button';
import { notificationService } from '../../services/notificationService';

export const LibraryManager: React.FC = () => {
  const { libraries, installLibrary, uninstallLibrary } = useProjectStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'installed'>('all');

  const filtered = libraries.filter((lib) => {
    const matchesQuery =
      lib.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lib.description.toLowerCase().includes(searchQuery.toLowerCase());
    if (filter === 'installed') {
      return matchesQuery && lib.isInstalled;
    }
    return matchesQuery;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
        <Library size={16} color="var(--accent-primary)" />
        <span className="text-sidebar-heading">PLATFORMIO LIBRARIES</span>
      </div>

      <div style={{ position: 'relative', marginBottom: '8px' }}>
        <input
          type="text"
          placeholder="Filter or search libraries..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{ width: '100%', paddingLeft: '26px' }}
        />
        <Search
          size={14}
          color="var(--text-muted)"
          style={{ position: 'absolute', left: '8px', top: '7px' }}
        />
      </div>

      <div style={{ display: 'flex', gap: '4px', marginBottom: '10px' }}>
        <button
          onClick={() => setFilter('all')}
          style={{
            flex: 1,
            padding: '3px 8px',
            fontSize: '11px',
            borderRadius: '3px',
            backgroundColor: filter === 'all' ? 'var(--accent-primary)' : 'var(--bg-hover)',
            color: filter === 'all' ? '#fff' : 'var(--text-secondary)',
          }}
        >
          Registry
        </button>
        <button
          onClick={() => setFilter('installed')}
          style={{
            flex: 1,
            padding: '3px 8px',
            fontSize: '11px',
            borderRadius: '3px',
            backgroundColor: filter === 'installed' ? 'var(--accent-primary)' : 'var(--bg-hover)',
            color: filter === 'installed' ? '#fff' : 'var(--text-secondary)',
          }}
        >
          Installed ({libraries.filter((l) => l.isInstalled).length})
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {filtered.map((lib) => (
          <div
            key={lib.id}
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <span style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
                {lib.name}
              </span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>v{lib.version}</span>
            </div>

            <p style={{ fontSize: '11px', color: 'var(--text-secondary)', lineHeight: '1.3' }}>
              {lib.description}
            </p>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
              <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>By {lib.author}</span>

              {lib.isInstalled ? (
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
                    <Check size={12} /> Installed
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      uninstallLibrary(lib.id);
                      notificationService.info(`Uninstalled ${lib.name}`);
                    }}
                  >
                    <Trash2 size={12} color="var(--error)" />
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Download size={12} />}
                  onClick={() => {
                    installLibrary(lib.id);
                    notificationService.success(`Installed ${lib.name} v${lib.version}`);
                  }}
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
