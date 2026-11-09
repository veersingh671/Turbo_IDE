import React, { useState } from 'react';
import { GitBranch, Check, RefreshCw, FileCode } from 'lucide-react';
import { Button } from '../common/Button';
import { notificationService } from '../../services/notificationService';

export const GitView: React.FC = () => {
  const [message, setMessage] = useState('');
  const [changedFiles, setChangedFiles] = useState([
    { path: 'src/main.cpp', status: 'M' },
    { path: 'platformio.ini', status: 'M' },
  ]);

  const handleCommit = () => {
    if (!message.trim()) {
      notificationService.warning('Please enter a commit message');
      return;
    }
    notificationService.success(`Committed changes: "${message}"`);
    setMessage('');
    setChangedFiles([]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <GitBranch size={16} color="var(--accent-primary)" />
          <span className="text-sidebar-heading">SOURCE CONTROL: GIT</span>
        </div>
        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>main</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
        <textarea
          placeholder="Message (Ctrl+Enter to commit)"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={3}
          style={{
            width: '100%',
            backgroundColor: 'var(--bg-main)',
            border: '1px solid var(--border-primary)',
            borderRadius: 'var(--radius-small)',
            padding: '6px',
            color: 'var(--text-primary)',
            resize: 'none',
            fontSize: '12px',
          }}
        />
        <Button variant="primary" icon={<Check size={14} />} onClick={handleCommit}>
          Commit
        </Button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
        <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
          CHANGES ({changedFiles.length})
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        {changedFiles.map((file) => (
          <div
            key={file.path}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 6px',
              fontSize: '12px',
              borderRadius: 'var(--radius-small)',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <FileCode size={14} color="#569CD6" />
              <span>{file.path}</span>
            </div>
            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--warning)' }}>
              {file.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
