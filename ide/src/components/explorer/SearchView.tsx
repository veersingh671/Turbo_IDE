import React, { useState } from 'react';
import { Search, Replace, ChevronDown, ChevronRight, FileCode } from 'lucide-react';
import { useEditorStore } from '../../stores/editorStore';

export const SearchView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const { openFile } = useEditorStore();

  const mockResults = [
    {
      file: 'src/main.cpp',
      matches: [
        { line: 5, text: 'Serial.begin(115200);' },
        { line: 7, text: 'Serial.println("[SYSTEM] ESP32 IoT Box initialized.");' },
        { line: 23, text: 'Serial.printf("%.2f,%.2f,%.2f\\n", temp, humidity, pressure);' },
      ],
    },
    {
      file: 'platformio.ini',
      matches: [
        { line: 5, text: 'monitor_speed = 115200' },
      ],
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '10px' }}>
      <span className="text-sidebar-heading" style={{ marginBottom: '8px' }}>SEARCH WORKSPACE</span>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
        <div style={{ position: 'relative' }}>
          <input
            type="text"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ width: '100%', paddingRight: '70px' }}
          />
          <div
            style={{
              position: 'absolute',
              right: '4px',
              top: '4px',
              display: 'flex',
              gap: '2px',
            }}
          >
            <button
              onClick={() => setMatchCase(!matchCase)}
              style={{
                fontSize: '10px',
                padding: '2px 4px',
                borderRadius: '2px',
                backgroundColor: matchCase ? 'var(--accent-primary)' : 'transparent',
                color: matchCase ? '#fff' : 'var(--text-muted)',
              }}
              title="Match Case"
            >
              Aa
            </button>
            <button
              onClick={() => setWholeWord(!wholeWord)}
              style={{
                fontSize: '10px',
                padding: '2px 4px',
                borderRadius: '2px',
                backgroundColor: wholeWord ? 'var(--accent-primary)' : 'transparent',
                color: wholeWord ? '#fff' : 'var(--text-muted)',
              }}
              title="Match Whole Word"
            >
              \b
            </button>
            <button
              onClick={() => setUseRegex(!useRegex)}
              style={{
                fontSize: '10px',
                padding: '2px 4px',
                borderRadius: '2px',
                backgroundColor: useRegex ? 'var(--accent-primary)' : 'transparent',
                color: useRegex ? '#fff' : 'var(--text-muted)',
              }}
              title="Use Regular Expression"
            >
              .*
            </button>
          </div>
        </div>

        <div style={{ position: 'relative' }}>
          <input
            type="text"
            placeholder="Replace"
            value={replaceQuery}
            onChange={(e) => setReplaceQuery(e.target.value)}
            style={{ width: '100%' }}
          />
        </div>
      </div>

      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
        4 results in 2 files
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {mockResults.map((res) => (
          <div key={res.file} style={{ display: 'flex', flexDirection: 'column' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text-primary)',
                padding: '2px 0',
              }}
            >
              <FileCode size={13} color="var(--accent-primary)" />
              <span>{res.file}</span>
            </div>
            {res.matches.map((m, idx) => (
              <div
                key={idx}
                onClick={() =>
                  openFile({
                    path: res.file,
                    name: res.file.split('/').pop() || res.file,
                    language: 'cpp',
                    content: '',
                  })
                }
                style={{
                  padding: '2px 8px 2px 20px',
                  fontSize: '11px',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <span style={{ color: 'var(--accent-primary)', marginRight: '6px' }}>
                  {m.line}:
                </span>
                <span>{m.text}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
