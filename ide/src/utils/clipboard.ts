interface ClipboardBridge {
  writeText?: (text: string) => boolean | void | Promise<boolean | void>;
  readText?: () => string | Promise<string>;
}

function getBridge(): ClipboardBridge | undefined {
  return (window as any).ideBackend?.clipboard as ClipboardBridge | undefined;
}

function legacyCopy(value: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function writeClipboardText(text: string): Promise<boolean> {
  const value = String(text ?? '');
  const bridge = getBridge();
  if (bridge?.writeText) {
    try {
      const result = await bridge.writeText(value);
      if (result !== false) return true;
    } catch {
      // Fall through to browser clipboard APIs.
    }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to legacy execCommand copy.
  }
  return legacyCopy(value);
}

export async function readClipboardText(): Promise<string> {
  const bridge = getBridge();
  if (bridge?.readText) {
    try {
      return String((await bridge.readText()) ?? '');
    } catch {
      // Fall through to browser clipboard APIs.
    }
  }
  try {
    if (navigator.clipboard?.readText) {
      return String((await navigator.clipboard.readText()) ?? '');
    }
  } catch {
    // Clipboard read unavailable.
  }
  return '';
}
