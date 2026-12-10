import React, { useCallback, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { useEditorStore } from '../../stores/editorStore';
import { useProjectStore } from '../../stores/projectStore';
import { FileTreeItemData } from '../../types/editor';
import { SidebarViewHeader } from '../common/SidebarViewHeader';
import { FileLanguageIcon } from './FileLanguageIcon';

interface SearchMatch { line: number; text: string; }
interface SearchResult { file: string; matches: SearchMatch[]; }

const IGNORED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'pdf', 'mp3', 'mp4', 'zip', 'bin', 'elf', 'o', 'obj', 'a', 'lib', 'so', 'dll', 'exe']);

function flattenFiles(items: FileTreeItemData[], output: FileTreeItemData[] = []) {
  for (const item of items) {
    if (item.isDirectory) flattenFiles(item.children || [], output);
    else output.push(item);
  }
  return output;
}

export const SearchView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState('');
  const openFileFromDisk = useEditorStore((state) => state.openFileFromDisk);
  const fileTree = useProjectStore((state) => state.fileTree);

  const runSearch = useCallback(async () => {
    if (!query.trim()) { setResults([]); setError(''); return; }
    const ide = (window as any).ideBackend;
    if (!ide?.fs?.readFile) { setError('Search is available when the IDE filesystem is connected.'); return; }
    let matcher: RegExp;
    try {
      const source = useRegex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      matcher = new RegExp(wholeWord ? `\\b${source}\\b` : source, matchCase ? 'g' : 'gi');
    } catch {
      setError('Invalid regular expression.');
      return;
    }
    setIsSearching(true);
    setError('');
    try {
      const nextResults: SearchResult[] = [];
      const files = flattenFiles(fileTree).slice(0, 1000);
      for (const file of files) {
        const extension = file.name.split('.').pop()?.toLowerCase() || '';
        if (IGNORED_EXTENSIONS.has(extension)) continue;
        const response = await ide.fs.readFile(file.path);
        if (!response?.success || typeof response.content !== 'string' || response.content.length > 2_000_000) continue;
        const matches: SearchMatch[] = [];
        response.content.split(/\r?\n/).forEach((line: string, index: number) => {
          matcher.lastIndex = 0;
          if (matcher.test(line)) matches.push({ line: index + 1, text: line.trim() || ' ' });
        });
        if (matches.length) nextResults.push({ file: file.path, matches });
      }
      setResults(nextResults);
    } catch (searchError: any) {
      setError(searchError?.message || 'Workspace search failed.');
    } finally {
      setIsSearching(false);
    }
  }, [fileTree, matchCase, query, useRegex, wholeWord]);

  const totalMatches = results.reduce((total, result) => total + result.matches.length, 0);
  return (
    <div className="sidebar-panel-shell">
      <SidebarViewHeader title="SEARCH" badge={results.length > 0 ? totalMatches : undefined} />
      <div style={{ padding: '10px 12px 6px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ position: 'relative' }}>
          <input type="text" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void runSearch(); }} style={{ width: '100%', paddingRight: '80px', height: '28px', fontSize: '12.5px' }} aria-label="Search workspace" />
          <div style={{ position: 'absolute', right: '4px', top: '3px', display: 'flex', gap: '2px' }}>
            <button onClick={() => setMatchCase(!matchCase)} title="Match Case" style={{ fontSize: '11px', padding: '2px 5px', borderRadius: '3px', backgroundColor: matchCase ? 'var(--accent-primary)' : 'transparent', color: matchCase ? '#fff' : 'var(--text-muted)' }}>Aa</button>
            <button onClick={() => setWholeWord(!wholeWord)} title="Match Whole Word" style={{ fontSize: '11px', padding: '2px 5px', borderRadius: '3px', backgroundColor: wholeWord ? 'var(--accent-primary)' : 'transparent', color: wholeWord ? '#fff' : 'var(--text-muted)' }}>\b</button>
            <button onClick={() => setUseRegex(!useRegex)} title="Use Regular Expression" style={{ fontSize: '11px', padding: '2px 5px', borderRadius: '3px', backgroundColor: useRegex ? 'var(--accent-primary)' : 'transparent', color: useRegex ? '#fff' : 'var(--text-muted)' }}>.*</button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <input type="text" placeholder="Replace" value={replaceQuery} onChange={(event) => setReplaceQuery(event.target.value)} style={{ width: '100%', height: '28px', fontSize: '12.5px' }} aria-label="Replace text" />
          <button onClick={() => void runSearch()} title="Search workspace" aria-label="Search workspace" disabled={isSearching} className="sidebar-btn-secondary" style={{ minWidth: '32px', height: '28px', padding: 0 }}>{isSearching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}</button>
        </div>
        {error && <div style={{ color: 'var(--error)', fontSize: '12px' }}>{error}</div>}
        {!error && query && !isSearching && <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{totalMatches} results in {results.length} files</div>}
      </div>
      <div className="sidebar-panel-scroll" style={{ padding: '4px 8px 12px', gap: '6px' }}>
        {!isSearching && query && !results.length && !error && <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', padding: '6px 4px' }}>No results found.</div>}
        {results.map((result) => {
          const fileName = result.file.split(/[/\\]/).pop() || result.file;
          return (
            <div key={result.file}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)', padding: '3px 4px' }}>
                <FileLanguageIcon fileName={fileName} size={14} />
                <span title={result.file} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fileName}</span>
                <span className="explorer-row-hint">{result.file}</span>
              </div>
              {result.matches.map((match) => (
                <div key={`${result.file}:${match.line}`} onClick={() => void openFileFromDisk(result.file)} style={{ padding: '3px 8px 3px 22px', fontSize: '12px', color: 'var(--text-secondary)', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', borderRadius: '3px' }} onMouseEnter={(event) => (event.currentTarget.style.backgroundColor = 'var(--bg-hover)')} onMouseLeave={(event) => (event.currentTarget.style.backgroundColor = 'transparent')}>
                  <span style={{ color: 'var(--accent-primary)', marginRight: '6px' }}>{match.line}:</span>
                  <span>{match.text}</span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
};
