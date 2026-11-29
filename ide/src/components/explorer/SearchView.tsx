import React, { useCallback, useState } from 'react';
import { FileCode, Loader2, Search } from 'lucide-react';
import { useEditorStore } from '../../stores/editorStore';
import { useProjectStore } from '../../stores/projectStore';
import { FileTreeItemData } from '../../types/editor';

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
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '12px' }}>
      <span className="text-sidebar-heading" style={{ marginBottom: '10px' }}>SEARCH WORKSPACE</span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
        <div style={{ position: 'relative' }}>
          <input type="text" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void runSearch(); }} style={{ width: '100%', paddingRight: '80px', height: '30px', fontSize: '13px' }} aria-label="Search workspace" />
          <div style={{ position: 'absolute', right: '4px', top: '3px', display: 'flex', gap: '2px' }}>
            <button onClick={() => setMatchCase(!matchCase)} title="Match Case" style={{ fontSize: '11px', padding: '3px 5px', borderRadius: '3px', backgroundColor: matchCase ? 'var(--accent-primary)' : 'transparent', color: matchCase ? '#fff' : 'var(--text-muted)' }}>Aa</button>
            <button onClick={() => setWholeWord(!wholeWord)} title="Match Whole Word" style={{ fontSize: '11px', padding: '3px 5px', borderRadius: '3px', backgroundColor: wholeWord ? 'var(--accent-primary)' : 'transparent', color: wholeWord ? '#fff' : 'var(--text-muted)' }}>\b</button>
            <button onClick={() => setUseRegex(!useRegex)} title="Use Regular Expression" style={{ fontSize: '11px', padding: '3px 5px', borderRadius: '3px', backgroundColor: useRegex ? 'var(--accent-primary)' : 'transparent', color: useRegex ? '#fff' : 'var(--text-muted)' }}>.*</button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <input type="text" placeholder="Replace" value={replaceQuery} onChange={(event) => setReplaceQuery(event.target.value)} style={{ width: '100%', height: '30px', fontSize: '13px' }} aria-label="Replace text" />
          <button onClick={() => void runSearch()} title="Search workspace" aria-label="Search workspace" disabled={isSearching} style={{ minWidth: '34px', height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{isSearching ? <Loader2 size={15} className="spin" /> : <Search size={15} />}</button>
        </div>
      </div>
      {error && <div style={{ color: 'var(--text-danger, #f48771)', fontSize: '12px', marginBottom: '8px' }}>{error}</div>}
      {!error && query && !isSearching && <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px' }}>{totalMatches} results in {results.length} files</div>}
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {!isSearching && query && !results.length && !error && <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>No results found.</div>}
        {results.map((result) => <div key={result.file}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', padding: '3px 0' }}><FileCode size={14} color="var(--accent-primary)" /><span title={result.file}>{result.file}</span></div>
          {result.matches.map((match) => <div key={`${result.file}:${match.line}`} onClick={() => void openFileFromDisk(result.file)} style={{ padding: '3px 8px 3px 22px', fontSize: '12.5px', color: 'var(--text-secondary)', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} onMouseEnter={(event) => (event.currentTarget.style.backgroundColor = 'var(--bg-hover)')} onMouseLeave={(event) => (event.currentTarget.style.backgroundColor = 'transparent')}><span style={{ color: 'var(--accent-primary)', marginRight: '6px' }}>{match.line}:</span><span>{match.text}</span></div>)}
        </div>)}
      </div>
    </div>
  );
};
