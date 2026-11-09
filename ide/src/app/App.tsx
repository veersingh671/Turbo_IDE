import React from 'react';
import { Workbench } from '../components/workbench/Workbench';
import { useWorkbench } from '../hooks/useWorkbench';
import { useTheme } from '../hooks/useTheme';

export const App: React.FC = () => {
  // Mount global keyboard shortcuts and theme sync
  useWorkbench();
  useTheme();

  return <Workbench />;
};
