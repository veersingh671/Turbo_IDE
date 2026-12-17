import React from 'react';

interface SidebarViewHeaderProps {
  title: string;
  badge?: string | number;
  actions?: React.ReactNode;
}

/**
 * Unified Primary Side Bar header bar with accent mark and optional count badge.
 */
export const SidebarViewHeader: React.FC<SidebarViewHeaderProps> = ({
  title,
  badge,
  actions,
}) => (
  <header className="sidebar-view-header">
    <div className="sidebar-view-header-title">
      <span className="sidebar-view-header-pip" />
      <span>{title}</span>
      {badge !== undefined && badge !== '' && (
        <span className="sidebar-view-header-badge">{badge}</span>
      )}
    </div>
    {actions && <div className="sidebar-view-header-actions">{actions}</div>}
  </header>
);
