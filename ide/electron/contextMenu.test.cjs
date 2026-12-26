const test = require('node:test');
const assert = require('node:assert/strict');
const { buildContextMenuTemplate } = require('./contextMenu.cjs');

test('buildContextMenuTemplate offers cut/copy/paste/selectAll for editable fields', () => {
  const template = buildContextMenuTemplate({
    isEditable: true,
    selectionText: 'hello',
    editFlags: { canCut: true, canCopy: true, canPaste: false, canSelectAll: true },
  });

  assert.deepEqual(
    template.map((item) => item.role || item.type),
    ['cut', 'copy', 'paste', 'separator', 'selectAll']
  );
  assert.equal(template.find((item) => item.role === 'paste').enabled, false);
});

test('buildContextMenuTemplate offers copy/selectAll for selected page text', () => {
  const template = buildContextMenuTemplate({
    isEditable: false,
    selectionText: 'build error line',
  });

  assert.deepEqual(
    template.map((item) => item.role || item.type),
    ['copy', 'separator', 'selectAll']
  );
});

test('buildContextMenuTemplate is empty when nothing is editable or selected', () => {
  assert.deepEqual(buildContextMenuTemplate({ isEditable: false, selectionText: '' }), []);
  assert.deepEqual(buildContextMenuTemplate(), []);
});
