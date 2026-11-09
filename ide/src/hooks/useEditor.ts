import { useEditorStore } from '../stores/editorStore';

export const useEditor = () => {
  const store = useEditorStore();
  const activeFile = store.openFiles.find((f) => f.path === store.activeFilePath) || null;

  return {
    ...store,
    activeFile,
  };
};
