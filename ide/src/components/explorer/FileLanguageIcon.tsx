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
  siErlang,
  siFortran,
  siGit,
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
  siMysql,
  siNixos,
  siOpenjdk,
  siOcaml,
  siPhp,
  siPlatformio,
  siPerl,
  siPostgresql,
  siPython,
  siR,
  siRuby,
  siRacket,
  siRust,
  siScala,
  siSass,
  siSvelte,
  siShell,
  siSqlite,
  siSwift,
  siToml,
  siTypescript,
  siVuedotjs,
  siGnu,
  siWebassembly,
  siXml,
  siYaml,
  type SimpleIcon,
} from 'simple-icons';
import { FileCode } from 'lucide-react';

const ICONS_BY_EXTENSION: Record<string, SimpleIcon> = {
  c: siC,
  cc: siCplusplus,
  cs: siDotnet,
  cpp: siCplusplus,
  cxx: siCplusplus,
  h: siCplusplus,
  hh: siCplusplus,
  hpp: siCplusplus,
  hxx: siCplusplus,
  ino: siArduino,
  pde: siArduino,
  s: siAssemblyscript,
  ld: siGnu,
  js: siJavascript,
  cjs: siJavascript,
  mjs: siJavascript,
  jsx: siJavascript,
  ts: siTypescript,
  cts: siTypescript,
  mts: siTypescript,
  tsx: siTypescript,
  vue: siVuedotjs,
  svelte: siSvelte,
  env: siDotenv,
  cmake: siCmake,
  mk: siC,
  py: siPython,
  pyw: siPython,
  pyc: siPython,
  pyi: siPython,
  rs: siRust,
  go: siGo,
  dart: siDart,
  ex: siElixir,
  exs: siElixir,
  erl: siErlang,
  hrl: siErlang,
  f: siFortran,
  f90: siFortran,
  graphql: siGraphql,
  gql: siGraphql,
  hs: siHaskell,
  jl: siJulia,
  ml: siOcaml,
  mli: siOcaml,
  pl: siPerl,
  r: siR,
  rkt: siRacket,
  scala: siScala,
  sc: siScala,
  wasm: siWebassembly,
  as: siAssemblyscript,
  java: siOpenjdk,
  html: siHtml5,
  htm: siHtml5,
  css: siCss,
  scss: siSass,
  sass: siSass,
  json: siJson,
  xml: siXml,
  yaml: siYaml,
  yml: siYaml,
  toml: siToml,
  md: siMarkdown,
  markdown: siMarkdown,
  php: siPhp,
  rb: siRuby,
  kt: siKotlin,
  kts: siKotlin,
  swift: siSwift,
  lua: siLua,
  bazel: siBazel,
  nix: siNixos,
  sql: siSqlite,
  ps1: siShell,
  psm1: siShell,
  bat: siShell,
  cmd: siShell,
  sh: siShell,
  bash: siShell,
  zsh: siShell,
};

interface FileLanguageIconProps {
  fileName: string;
  size?: number;
}

export const FileLanguageIcon: React.FC<FileLanguageIconProps> = ({ fileName, size = 16 }) => {
  const normalizedName = fileName.toLowerCase();
  const extension = normalizedName.includes('.') ? normalizedName.split('.').pop() || '' : '';
  let icon: SimpleIcon | undefined;

  if (normalizedName === 'platformio.ini') {
    icon = siPlatformio;
  } else if (normalizedName === 'dockerfile') {
    icon = siDocker;
  } else if (normalizedName === 'cmakelists.txt') {
    icon = siCmake;
  } else if (normalizedName === 'cargo.toml') {
    icon = siRust;
  } else if (normalizedName === 'makefile' || normalizedName === 'gnumakefile') {
    icon = siC;
  } else if (normalizedName === 'go.mod' || normalizedName === 'go.sum') {
    icon = siGo;
  } else if (normalizedName === 'requirements.txt' || normalizedName === 'pyproject.toml') {
    icon = siPython;
  } else if (normalizedName === 'package.json' || normalizedName === 'tsconfig.json') {
    icon = siJson;
  } else if (normalizedName === '.gitignore' || normalizedName === '.gitattributes') {
    icon = siGit;
  } else if (normalizedName === 'schema.sql') {
    icon = siPostgresql;
  } else {
    icon = ICONS_BY_EXTENSION[extension];
  }

  if (!icon) {
    return (
      <span className="file-language-fallback" title="Text file" aria-label="Text file">
        <FileCode size={size} />
      </span>
    );
  }

  const fill = icon.hex === '000000' ? 'var(--text-secondary)' : `#${icon.hex}`;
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
      style={{ flexShrink: 0 }}
    >
      <title>{icon.title}</title>
      <path d={icon.path} />
    </svg>
  );
};
