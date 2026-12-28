import { BuildFailureExplanation } from '../types/project';
import { ProblemItem } from '../types/editor';

const stripAnsi = (value: string) => value.replace(/\u001b\[[0-9;]*m/g, '');
const stripStreamPrefixes = (value: string) =>
  value
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\[stderr\]\s*)+/i, ''))
    .join('\n');

export const toWorkspaceRelativePath = (filePath: string, workspacePath?: string): string => {
  const clean = filePath.trim().replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/^\.\//, '');
  if (!workspacePath) return clean;
  const normRoot = workspacePath
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/{2,}/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase();
  if (normRoot && clean.toLowerCase().startsWith(`${normRoot}/`)) {
    return clean.slice(normRoot.length + 1);
  }
  return clean;
};

export const doesProblemMatchFile = (
  problemFile: string,
  editorFilePath: string,
  workspacePath?: string
): boolean => {
  const normProb = toWorkspaceRelativePath(problemFile, workspacePath).toLowerCase();
  const normEditor = toWorkspaceRelativePath(editorFilePath, workspacePath).toLowerCase();
  if (!normProb || !normEditor) return false;
  if (normProb === normEditor) return true;
  if (normProb.endsWith(`/${normEditor}`) || normEditor.endsWith(`/${normProb}`)) return true;
  return false;
};

export const parseBuildProblems = (
  logs: string[],
  error?: string,
  workspacePath?: string
): ProblemItem[] => {
  const output = stripStreamPrefixes(stripAnsi(`${logs.join('\n')}\n${error || ''}`));
  const lines = output.split(/\r?\n/);
  const problems: ProblemItem[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const match = line.match(
      /^\s*((?:[A-Za-z]:)?[^:\r\n]+):(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note):\s*(.+)$/i
    );
    if (!match) continue;
    const rawKind = match[4].toLowerCase();
    if (rawKind === 'note') continue;

    const file = toWorkspaceRelativePath(match[1], workspacePath);
    const lineNumber = parseInt(match[2], 10) || 1;
    const column = match[3] ? parseInt(match[3], 10) || 1 : 1;
    const message = match[5].trim();
    const severity: ProblemItem['severity'] = rawKind.includes('error') ? 'error' : 'warning';

    const dedupeKey = `${severity}:${file}:${lineNumber}:${column}:${message}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    problems.push({
      id: `build-${problems.length + 1}`,
      severity,
      message,
      file,
      line: lineNumber,
      column,
      source: 'Compiler',
    });
    if (problems.length >= 100) break;
  }

  return problems;
};

export const explainBuildFailure = (
  logs: string[],
  error?: string
): BuildFailureExplanation => {
  const output = stripStreamPrefixes(stripAnsi(`${logs.join('\n')}\n${error || ''}`));
  const firstCompilerError = output.match(
    /(?:^|\n)\s*(.+?):(\d+):(?:(\d+):)?\s*(?:fatal )?error:\s*(.+)/i
  );
  const location = firstCompilerError
    ? `${firstCompilerError[1]}:${firstCompilerError[2]}`
    : undefined;
  const compilerDetail = firstCompilerError?.[4]?.trim();

  const missingHeader = output.match(
    /fatal error:\s*['"]?([^'":\r\n]+?\.(?:h|hpp|hh))['"]?:\s*(?:No such file or directory|file not found)/i
  );
  if (missingHeader) {
    return {
      title: 'A required library or header is missing',
      reason: `The compiler could not find "${missingHeader[1].trim()}".`,
      nextStep: 'Install the library that provides this file, then check the #include spelling and rebuild.',
      detail: location,
    };
  }

  const missingPackage =
    output.match(/Could not find the package with\s+['"]([^'"\r\n]+)['"]/i) ||
    output.match(/(?:Could not find the package|Package)\s+(?:with\s+)?['"]?([^'"\r\n]+)['"]?/i);
  if (missingPackage) {
    return {
      title: 'A PlatformIO package is missing',
      reason: `PlatformIO could not resolve "${missingPackage[1].trim()}".`,
      nextStep: 'Run the build again with an internet connection, then verify the platform and library versions in platformio.ini.',
      detail: location,
    };
  }

  const declaredName = output.match(/['"]([^'"]+)['"]\s+was not declared in this scope/i);
  if (declaredName) {
    return {
      title: 'Code uses an unknown name',
      reason: `"${declaredName[1]}" has not been declared where it is used.`,
      nextStep: 'Check for a typo and make sure the right declaration or library header is included.',
      detail: location,
    };
  }

  if (/undefined reference to|undefined symbol/i.test(output)) {
    const symbol = output.match(/undefined reference to\s+[`']([^`']+)[`']/i)?.[1];
    return {
      title: 'A function or variable has no implementation',
      reason: symbol ? `The linker could not find "${symbol}".` : 'The linker could not find a required function or variable.',
      nextStep: 'Check that its source file is part of the project and that the required library is installed.',
      detail: location,
    };
  }

  if (/multiple definition of|duplicate symbol/i.test(output)) {
    return {
      title: 'Code is defined more than once',
      reason: 'The same function or global variable appears in multiple compiled files.',
      nextStep: 'Keep one definition and use a declaration in shared headers.',
      detail: location,
    };
  }

  if (/region [`'"]?(?:flash|iram|dram|text)[^`'"]*[`'"]? overflowed|text section exceeds|not enough space/i.test(output)) {
    return {
      title: 'Firmware is too large for the board',
      reason: 'The compiled program exceeds the available flash or memory.',
      nextStep: 'Remove unused code or libraries, or select a board with more available memory.',
    };
  }

  if (/expected .+ before|expected .+ at end of|missing terminating ['"]|stray ['"]/i.test(output)) {
    return {
      title: 'There is a C++ syntax error',
      reason: compilerDetail || 'The compiler found code that does not follow C++ syntax.',
      nextStep: 'Check the indicated line and the line immediately before it for a missing semicolon, bracket, or quote.',
      detail: location,
    };
  }

  if (/pio(?:\.exe)?['"]?\s*(?:is not recognized|not found)|spawn\s+pio(?:\.exe)?.*enoent/i.test(output)) {
    return {
      title: 'PlatformIO could not be started',
      reason: 'The PlatformIO command-line tool is not installed or could not be found.',
      nextStep: 'Install PlatformIO or verify that its executable is available to the IDE.',
    };
  }

  if (/unknownenvnameerror|environment .+ not found|unknown environment/i.test(output)) {
    return {
      title: 'The selected build environment is not configured',
      reason: 'PlatformIO could not find the selected environment in platformio.ini.',
      nextStep: 'Check that platformio.ini contains a matching [env:...] section.',
    };
  }

  if (/failed to download|could not install|unknownpackageerror|connection (?:timed out|refused)|network is unreachable|ssl error|temporary failure/i.test(output)) {
    return {
      title: 'A build dependency could not be downloaded',
      reason: 'PlatformIO could not reach or install a required platform or library package.',
      nextStep: 'Check your internet connection and the package name/version in platformio.ini, then rebuild.',
    };
  }

  if (firstCompilerError) {
    return {
      title: 'The compiler found an error in the code',
      reason: compilerDetail || 'The compiler reported an error.',
      nextStep: 'Open the indicated source file and fix this first compiler error before addressing later messages.',
      detail: location,
    };
  }

  return {
    title: 'The build stopped before reporting a specific cause',
    reason: error && !/exited with code|terminated with exit code/i.test(error)
      ? error
      : 'The build tool stopped, but its output did not include a recognizable compiler error.',
    nextStep: 'Review the build output below, especially the first error or fatal error message.',
  };
};
