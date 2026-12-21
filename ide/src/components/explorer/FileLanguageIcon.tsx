import React from 'react';
import {
  siArduino,
  siAssemblyscript,
  siBazel,
  siC,
  siCplusplus,
  siCmake,
  siCss,
  siDart,
  siDotenv,
  siDotnet,
  siDocker,
  siElixir,
  siElectron,
  siErlang,
  siFortran,
  siGit,
  siGnubash,
  siGo,
  siGraphql,
  siHaskell,
  siHtml5,
  siJavascript,
  siJson,
  siJulia,
  siKotlin,
  siLua,
  siMarkdown,
  siNixos,
  siNodedotjs,
  siNpm,
  siOcaml,
  siOpenjdk,
  siPerl,
  siPhp,
  siPlatformio,
  siPostgresql,
  siPython,
  siR,
  siRacket,
  siReact,
  siRuby,
  siRust,
  siSass,
  siScala,
  siSqlite,
  siSvelte,
  siSwift,
  siToml,
  siTypescript,
  siVite,
  siVuedotjs,
  siGnu,
  siWebassembly,
  siXml,
  siYaml,
  type SimpleIcon,
} from 'simple-icons';
import {
  Archive,
  Cpu,
  FileCode,
  FileText,
  Image as ImageIcon,
  Lock,
  Settings2,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { TurboIdeLogo } from '../common/BrandLogo';

interface IconEntry {
  icon: SimpleIcon;
  colorOverride?: string;
}

const ICONS_BY_EXTENSION: Record<string, IconEntry> = {
  // Embedded & Systems
  c: { icon: siC, colorOverride: '#5C8DBC' },
  cc: { icon: siCplusplus, colorOverride: '#659AD2' },
  cpp: { icon: siCplusplus, colorOverride: '#659AD2' },
  cxx: { icon: siCplusplus, colorOverride: '#659AD2' },
  ino: { icon: siArduino, colorOverride: '#00979D' },
  pde: { icon: siArduino, colorOverride: '#00979D' },
  s: { icon: siAssemblyscript, colorOverride: '#6E9F18' },
  asm: { icon: siAssemblyscript, colorOverride: '#6E9F18' },
  ld: { icon: siGnu, colorOverride: '#E06C75' },
  cmake: { icon: siCmake, colorOverride: '#064F8C' },
  mk: { icon: siGnu, colorOverride: '#E5C07B' },

  // Web & JS/TS Ecosystem
  js: { icon: siJavascript, colorOverride: '#F7DF1E' },
  mjs: { icon: siJavascript, colorOverride: '#F7DF1E' },
  cjs: { icon: siNodedotjs, colorOverride: '#5FA04E' },
  jsx: { icon: siReact, colorOverride: '#61DAFB' },
  ts: { icon: siTypescript, colorOverride: '#3178C6' },
  cts: { icon: siTypescript, colorOverride: '#3178C6' },
  mts: { icon: siTypescript, colorOverride: '#3178C6' },
  tsx: { icon: siReact, colorOverride: '#61DAFB' },
  vue: { icon: siVuedotjs, colorOverride: '#4FC08D' },
  svelte: { icon: siSvelte, colorOverride: '#FF3E00' },
  html: { icon: siHtml5, colorOverride: '#E34F26' },
  htm: { icon: siHtml5, colorOverride: '#E34F26' },
  css: { icon: siCss, colorOverride: '#42A5F5' },
  scss: { icon: siSass, colorOverride: '#CC6699' },
  sass: { icon: siSass, colorOverride: '#CC6699' },

  // Data & Config
  json: { icon: siJson, colorOverride: '#CBCB41' },
  jsonc: { icon: siJson, colorOverride: '#CBCB41' },
  xml: { icon: siXml, colorOverride: '#E37933' },
  yaml: { icon: siYaml, colorOverride: '#E06C75' },
  yml: { icon: siYaml, colorOverride: '#E06C75' },
  toml: { icon: siToml, colorOverride: '#E07A5F' },
  env: { icon: siDotenv, colorOverride: '#ECD53F' },
  md: { icon: siMarkdown, colorOverride: '#519ABA' },
  markdown: { icon: siMarkdown, colorOverride: '#519ABA' },

  // Other Languages
  py: { icon: siPython, colorOverride: '#4B8BBE' },
  pyw: { icon: siPython, colorOverride: '#4B8BBE' },
  pyc: { icon: siPython, colorOverride: '#4B8BBE' },
  pyi: { icon: siPython, colorOverride: '#4B8BBE' },
  rs: { icon: siRust, colorOverride: '#DEA584' },
  go: { icon: siGo, colorOverride: '#00ADD8' },
  dart: { icon: siDart, colorOverride: '#0175C2' },
  cs: { icon: siDotnet, colorOverride: '#68217A' },
  ex: { icon: siElixir, colorOverride: '#A074C4' },
  exs: { icon: siElixir, colorOverride: '#A074C4' },
  erl: { icon: siErlang, colorOverride: '#A90533' },
  hrl: { icon: siErlang, colorOverride: '#A90533' },
  f: { icon: siFortran, colorOverride: '#734F96' },
  f90: { icon: siFortran, colorOverride: '#734F96' },
  graphql: { icon: siGraphql, colorOverride: '#E10098' },
  gql: { icon: siGraphql, colorOverride: '#E10098' },
  hs: { icon: siHaskell, colorOverride: '#A074C4' },
  jl: { icon: siJulia, colorOverride: '#9558B2' },
  ml: { icon: siOcaml, colorOverride: '#EC6813' },
  mli: { icon: siOcaml, colorOverride: '#EC6813' },
  pl: { icon: siPerl, colorOverride: '#39457E' },
  r: { icon: siR, colorOverride: '#276DC3' },
  rkt: { icon: siRacket, colorOverride: '#9F1D20' },
  scala: { icon: siScala, colorOverride: '#DC322F' },
  sc: { icon: siScala, colorOverride: '#DC322F' },
  wasm: { icon: siWebassembly, colorOverride: '#654FF0' },
  as: { icon: siAssemblyscript, colorOverride: '#007AAC' },
  java: { icon: siOpenjdk, colorOverride: '#E76F00' },
  php: { icon: siPhp, colorOverride: '#777BB4' },
  rb: { icon: siRuby, colorOverride: '#CC342D' },
  kt: { icon: siKotlin, colorOverride: '#7F52FF' },
  kts: { icon: siKotlin, colorOverride: '#7F52FF' },
  swift: { icon: siSwift, colorOverride: '#F05138' },
  lua: { icon: siLua, colorOverride: '#51A0CF' },
  bazel: { icon: siBazel, colorOverride: '#43A047' },
  nix: { icon: siNixos, colorOverride: '#5277C3' },
  sql: { icon: siSqlite, colorOverride: '#4FC1FF' },

  // Unix Shell Scripts (GNU Bash)
  sh: { icon: siGnubash, colorOverride: '#4EAA25' },
  bash: { icon: siGnubash, colorOverride: '#4EAA25' },
  zsh: { icon: siGnubash, colorOverride: '#4EAA25' },
};

interface FileLanguageIconProps {
  fileName: string;
  size?: number;
}

const HeaderBadgeIcon: React.FC<{ size: number; label: string; color?: string }> = ({
  size,
  label,
  color = '#A879D9',
}) => (
  <svg
    className="file-language-icon"
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label={label}
    style={{ flexShrink: 0, color }}
  >
    <title>{label}</title>
    <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="1.2" />
    <path d="M5 4.2V11.8M11 4.2V11.8M5 8H11" stroke={color} strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

const PowerShellBadgeIcon: React.FC<{ size: number }> = ({ size }) => (
  <svg
    className="file-language-icon"
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label="PowerShell script"
    style={{ flexShrink: 0, color: '#5391FE' }}
  >
    <title>PowerShell</title>
    <rect x="1.5" y="2" width="13" height="12" rx="2.2" fill="#2563EB" fillOpacity="0.24" stroke="#5391FE" strokeWidth="1.2" />
    <path d="M4.6 5.2L7.7 8L4.6 10.8" stroke="#60A5FA" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8.4 10.8H11.5" stroke="#93C5FD" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const WindowsBatchBadgeIcon: React.FC<{ size: number }> = ({ size }) => (
  <svg
    className="file-language-icon"
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label="Windows batch script"
    style={{ flexShrink: 0, color: '#4ADE80' }}
  >
    <title>Windows Command Script</title>
    <rect x="1.5" y="2" width="13" height="12" rx="2" fill="#16A34A" fillOpacity="0.18" stroke="#4ADE80" strokeWidth="1.2" />
    <path d="M4.2 5.4L6.8 8L4.2 10.6" stroke="#4ADE80" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7.8 10.6H11.6" stroke="#86EFAC" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const SvgBadgeIcon: React.FC<{ size: number }> = ({ size }) => (
  <svg
    className="file-language-icon"
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label="SVG vector graphic"
    style={{ flexShrink: 0, color: '#FFB13B' }}
  >
    <title>SVG</title>
    <polygon points="8,1.5 14.5,8 8,14.5 1.5,8" fill="#FFB13B" fillOpacity="0.2" stroke="#FFB13B" strokeWidth="1.3" />
    <circle cx="8" cy="8" r="2.1" fill="#FFB13B" />
  </svg>
);

export const FileLanguageIcon: React.FC<FileLanguageIconProps> = ({ fileName, size = 16 }) => {
  const normalizedName = fileName.toLowerCase();
  // Strip `.original` backup suffixes so backup sketches display their underlying Arduino logo
  const effectiveName = normalizedName.replace(/(\.original)+$/i, '');
  const extension = effectiveName.includes('.') ? effectiveName.split('.').pop() || '' : '';

  // Brand / Special Filenames
  if (effectiveName === 'turbo-ide.svg' || effectiveName === 'circuitforge.svg') {
    return <TurboIdeLogo size={size} title="Turbo IDE Logo" />;
  }
  if (effectiveName === 'platformio.ini') {
    return renderSimpleIcon(siPlatformio, size, '#F5822A');
  }
  if (effectiveName === 'package.json' || effectiveName === 'package-lock.json') {
    return renderSimpleIcon(siNpm, size, '#CB3837');
  }
  if (effectiveName === 'tsconfig.json' || /^tsconfig\..+\.json$/.test(effectiveName)) {
    return renderSimpleIcon(siTypescript, size, '#3178C6');
  }
  if (/^vite\.config\./.test(effectiveName)) {
    return renderSimpleIcon(siVite, size, '#9135FF');
  }
  if (effectiveName === 'main.cjs' || effectiveName === 'preload.cjs') {
    return renderSimpleIcon(siElectron, size, '#47848F');
  }
  if (effectiveName === 'dockerfile') {
    return renderSimpleIcon(siDocker, size, '#2496ED');
  }
  if (effectiveName === 'cmakelists.txt') {
    return renderSimpleIcon(siCmake, size, '#064F8C');
  }
  if (effectiveName === 'cargo.toml') {
    return renderSimpleIcon(siRust, size, '#DEA584');
  }
  if (effectiveName === 'makefile' || effectiveName === 'gnumakefile') {
    return renderSimpleIcon(siGnu, size, '#E5C07B');
  }
  if (effectiveName === 'go.mod' || effectiveName === 'go.sum') {
    return renderSimpleIcon(siGo, size, '#00ADD8');
  }
  if (effectiveName === 'requirements.txt' || effectiveName === 'pyproject.toml') {
    return renderSimpleIcon(siPython, size, '#4B8BBE');
  }
  if (effectiveName === '.gitignore' || effectiveName === '.gitattributes' || effectiveName === '.gitmodules') {
    return renderSimpleIcon(siGit, size, '#F03C2E');
  }
  if (effectiveName === 'schema.sql') {
    return renderSimpleIcon(siPostgresql, size, '#4169E1');
  }

  // C / C++ Header files & BearSSL T0
  if (['h', 'hh', 'hpp', 'hxx'].includes(extension)) {
    return <HeaderBadgeIcon size={size} label="C/C++ Header" color="#A879D9" />;
  }
  if (extension === 't0') {
    return <HeaderBadgeIcon size={size} label="T0 Source" color="#4EC9B0" />;
  }

  // PowerShell & Windows Batch/CMD
  if (['ps1', 'psm1', 'psd1'].includes(extension)) {
    return <PowerShellBadgeIcon size={size} />;
  }
  if (['cmd', 'bat'].includes(extension)) {
    return <WindowsBatchBadgeIcon size={size} />;
  }

  // Vector & Raster Images
  if (extension === 'svg') {
    return <SvgBadgeIcon size={size} />;
  }
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp'].includes(extension)) {
    return (
      <span className="file-language-fallback" title="Image asset" aria-label="Image asset" style={{ color: '#A074C4' }}>
        <ImageIcon size={size} />
      </span>
    );
  }

  // Matched SimpleIcons language logo
  const entry = ICONS_BY_EXTENSION[extension];
  if (entry) {
    return renderSimpleIcon(entry.icon, size, entry.colorOverride);
  }

  // Build, Ninja, Binary, Archive, Config, License, Text fallbacks
  if (extension === 'ninja' || effectiveName.startsWith('.ninja')) {
    return (
      <span className="file-language-fallback" title="Ninja build file" aria-label="Ninja build file" style={{ color: '#F48771' }}>
        <Wrench size={size} />
      </span>
    );
  }
  if (['bin', 'elf', 'o', 'obj', 'a', 'lib', 'dll', 'exe', 'map', 'rsp', 'd', 'checksum'].includes(extension)) {
    return (
      <span className="file-language-fallback" title="Build artifact" aria-label="Build artifact" style={{ color: '#E5C07B' }}>
        <Cpu size={size} />
      </span>
    );
  }
  if (['zip', 'tar', 'gz', '7z', 'rar'].includes(extension)) {
    return (
      <span className="file-language-fallback" title="Archive" aria-label="Archive" style={{ color: '#E5C07B' }}>
        <Archive size={size} />
      </span>
    );
  }
  if (effectiveName === 'license' || effectiveName.startsWith('license.')) {
    return (
      <span className="file-language-fallback" title="License" aria-label="License" style={{ color: 'var(--warning)' }}>
        <ShieldCheck size={size} />
      </span>
    );
  }
  if (extension === 'lock') {
    return (
      <span className="file-language-fallback" title="Lockfile" aria-label="Lockfile" style={{ color: 'var(--warning)' }}>
        <Lock size={size} />
      </span>
    );
  }
  if (['ini', 'cfg', 'conf', 'properties'].includes(extension)) {
    return (
      <span className="file-language-fallback" title="Configuration" aria-label="Configuration" style={{ color: 'var(--info)' }}>
        <Settings2 size={size} />
      </span>
    );
  }
  if (['txt', 'log'].includes(extension)) {
    return (
      <span className="file-language-fallback" title="Text file" aria-label="Text file" style={{ color: 'var(--text-secondary)' }}>
        <FileText size={size} />
      </span>
    );
  }

  return (
    <span className="file-language-fallback" title="File" aria-label="File">
      <FileCode size={size} />
    </span>
  );
};

function renderSimpleIcon(icon: SimpleIcon, size: number, colorOverride?: string) {
  const fill = colorOverride || (icon.hex === '000000' ? 'var(--text-secondary)' : `#${icon.hex}`);
  return (
    <svg
      className="file-language-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`${icon.title} file`}
      style={{ flexShrink: 0, color: fill }}
    >
      <title>{icon.title}</title>
      <path d={icon.path} />
    </svg>
  );
}
