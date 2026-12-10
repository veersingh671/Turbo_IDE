import React from 'react';

interface SidebarViewHeaderProps {
  title: string;
  badge?: string | number;
  actions?: React.ReactNode;
}

/**
 * Standard VS Code-style 35px view header bar used across all Primary Side Bar panels.
 */
export const SidebarViewHeader: React.FC<SidebarViewHeaderProps> = ({
  title,
  badge,
  actions,
}) => (
  <header className="sidebar-view-header">
    <div className="sidebar-view-header-title">
      <span>{title}</span>
      {badge !== undefined && badge !== '' && (
        <span className="sidebar-view-header-badge">{badge}</span>
      )}
    </div>
    {actions && <div className="sidebar-view-header-actions">{actions}</div>}
  </header>
);
