import { FileTreeItemData } from '../types/editor';

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  c: 'c', h: 'cpp', cc: 'cpp', cpp: 'cpp', cxx: 'cpp', hpp: 'cpp', ino: 'cpp', pde: 'cpp',
  s: 'asm', asm: 'asm', ld: 'plaintext', py: 'python', pyc: 'python', pyi: 'python',
  js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript', ts: 'typescript',
  tsx: 'typescript', html: 'html', htm: 'html', css: 'css', scss: 'scss', sass: 'scss',
  json: 'json', jsonc: 'json', vue: 'html', svelte: 'html', xml: 'xml', yaml: 'yaml', yml: 'yaml',
  ini: 'ini', toml: 'ini', env: 'ini', properties: 'ini', config: 'ini', cmake: 'cmake',
  mk: 'makefile', md: 'markdown', mdx: 'markdown', txt: 'plaintext', rst: 'restructuredtext',
  csv: 'plaintext', sh: 'shell', bash: 'shell', bat: 'bat', cmd: 'bat', ps1: 'powershell',
  sql: 'sql', log: 'log', lock: 'json', svg: 'xml',
};

const LANGUAGE_BY_FILENAME: Record<string, string> = {
  'platformio.ini': 'ini',
  'cmakelists.txt': 'cmake',
  makefile: 'makefile',
  gnumakefile: 'makefile',
  dockerfile: 'dockerfile',
  '.gitignore': 'ignore',
  '.gitattributes': 'ignore',
  '.gitmodules': 'ini',
};

export function getFileLanguage(fileName: string): string {
  const normalized = fileName.split(/[\\/]/).pop()?.toLowerCase() || '';
  if (LANGUAGE_BY_FILENAME[normalized]) return LANGUAGE_BY_FILENAME[normalized];
  const extension = normalized.includes('.') ? normalized.split('.').pop() || '' : '';
  return LANGUAGE_BY_EXTENSION[extension] || 'plaintext';
}

export function flattenFileTree(
  items: FileTreeItemData[],
  output: FileTreeItemData[] = []
): FileTreeItemData[] {
  for (const item of items) {
    if (item.isDirectory) {
      flattenFileTree(item.children || [], output);
    } else {
      output.push(item);
    }
  }
  return output;
}
