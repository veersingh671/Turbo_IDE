function buildContextMenuTemplate(params = {}) {
  const template = [];
  const flags = params.editFlags || {};
  const isEditable = Boolean(params.isEditable);
  const selectionText = typeof params.selectionText === 'string' ? params.selectionText : '';
  const hasSelection = selectionText.length > 0;

  if (isEditable) {
    template.push(
      { role: 'cut', enabled: flags.canCut !== false },
      { role: 'copy', enabled: flags.canCopy !== false },
      { role: 'paste', enabled: flags.canPaste !== false },
      { type: 'separator' },
      { role: 'selectAll', enabled: flags.canSelectAll !== false }
    );
  } else if (hasSelection) {
    template.push(
      { role: 'copy', enabled: true },
      { type: 'separator' },
      { role: 'selectAll', enabled: true }
    );
  }

  return template;
}

module.exports = { buildContextMenuTemplate };
