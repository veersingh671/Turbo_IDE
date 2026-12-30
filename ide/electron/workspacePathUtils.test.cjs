const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const WorkspacePathUtils = require('./workspacePathUtils.cjs');

const createTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'turbo-wspath-test-'));

test('stripDuplicatedWorkspacePrefix and resolveWorkspaceEntry unwrap duplicated workspace roots', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const normRoot = path.resolve(root).replace(/\\/g, '/');
  assert.equal(
    WorkspacePathUtils.resolveWorkspaceEntry(root, `${normRoot}/src/main.cpp`),
    path.join(root, 'src', 'main.cpp')
  );
  assert.equal(
    WorkspacePathUtils.resolveWorkspaceEntry(root, `${normRoot}/${normRoot}/src/foo.cpp`),
    path.join(root, 'src', 'foo.cpp')
  );
  assert.equal(
    WorkspacePathUtils.resolveWorkspaceEntry(root, `src/${normRoot}/include/cfg.h`),
    path.join(root, 'include', 'cfg.h')
  );
  assert.equal(
    WorkspacePathUtils.resolveWorkspaceEntry(root, '/src/bar.cpp'),
    path.join(root, 'src', 'bar.cpp')
  );
  assert.throws(
    () => WorkspacePathUtils.resolveWorkspaceEntry(root, '../outside/secret.txt'),
    /inside the active workspace/i
  );
});

test('resolveFileOperationPath preserves external files while deduplicating workspace paths', (t) => {
  const root = createTempDir();
  const external = createTempDir();
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(external, { recursive: true, force: true });
  });

  const externalSketch = path.join(external, 'Blink.ino');
  assert.equal(WorkspacePathUtils.resolveFileOperationPath(root, externalSketch), externalSketch);

  const normRoot = path.resolve(root).replace(/\\/g, '/');
  assert.equal(
    WorkspacePathUtils.resolveFileOperationPath(root, `src/${normRoot}/src/app.cpp`),
    path.join(root, 'src', 'app.cpp')
  );
});

test('resolveNewProjectDir prevents <name>/<name> doubling on empty matching folders', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const emptyProjFolder = path.join(root, 'My_Sensor');
  fs.mkdirSync(emptyProjFolder, { recursive: true });
  assert.equal(
    WorkspacePathUtils.resolveNewProjectDir({
      currentWorkspacePath: emptyProjFolder,
      hasActiveWorkspace: true,
      projName: 'My_Sensor',
    }),
    emptyProjFolder
  );

  assert.equal(
    WorkspacePathUtils.resolveNewProjectDir({
      currentWorkspacePath: emptyProjFolder,
      hasActiveWorkspace: true,
      projName: 'My_Sensor',
      location: emptyProjFolder,
    }),
    emptyProjFolder
  );

  const existingProj = path.join(root, 'ExistingProj');
  fs.mkdirSync(existingProj, { recursive: true });
  fs.writeFileSync(path.join(existingProj, 'platformio.ini'), '[env:esp32dev]\n', 'utf8');
  assert.equal(
    WorkspacePathUtils.resolveNewProjectDir({
      currentWorkspacePath: existingProj,
      hasActiveWorkspace: true,
      projName: 'SiblingProj',
    }),
    path.join(root, 'SiblingProj')
  );
});
