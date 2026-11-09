import { usePanelStore } from '../stores/panelStore';
import { useAppStore } from '../stores/appStore';

export const usePanel = () => {
  const panelStore = usePanelStore();
  const { bottomPanelVisible, toggleBottomPanel, setBottomPanelVisible } = useAppStore();

  return {
    ...panelStore,
    isVisible: bottomPanelVisible,
    toggleVisibility: toggleBottomPanel,
    setVisibility: setBottomPanelVisible,
  };
};
