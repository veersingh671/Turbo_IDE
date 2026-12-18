import React from 'react';
import { useNotificationStore } from '../../services/notificationService';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { NotificationType } from '../../types/workbench';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useNotificationStore();

  const getAccentColor = (type: NotificationType) => {
    switch (type) {
      case 'success':
        return 'var(--success)';
      case 'error':
        return 'var(--error)';
      case 'warning':
        return 'var(--warning)';
      case 'info':
      default:
        return 'var(--info)';
    }
  };

  const getIcon = (type: NotificationType) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 size={16} color="var(--success)" />;
      case 'error':
        return <AlertCircle size={16} color="var(--error)" />;
      case 'warning':
        return <AlertTriangle size={16} color="var(--warning)" />;
      case 'info':
      default:
        return <Info size={16} color="var(--info)" />;
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '38px',
        right: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        zIndex: 99999,
        maxWidth: '380px',
      }}
    >
      {toasts.map((toast) => {
        const accent = getAccentColor(toast.type);
        return (
          <div
            key={toast.id}
            style={{
              backgroundColor: 'var(--bg-panel)',
              border: '1px solid var(--border-primary)',
              borderLeft: `3px solid ${accent}`,
              boxShadow: '0 14px 36px rgba(0, 0, 0, 0.45)',
              borderRadius: '10px',
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              color: 'var(--text-primary)',
              fontSize: '12.5px',
            }}
            className="animate-fadeIn"
          >
            <div style={{ marginTop: '1px' }}>{getIcon(toast.type)}</div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <div style={{ fontWeight: 600 }}>{toast.message}</div>
              {toast.detail && (
                <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                  {toast.detail}
                </div>
              )}
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    removeToast(toast.id);
                  }}
                  style={{
                    marginTop: '4px',
                    alignSelf: 'flex-start',
                    fontSize: '11.5px',
                    color: 'var(--accent-bright)',
                    fontWeight: 600,
                  }}
                >
                  {toast.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              title="Dismiss"
              onClick={() => removeToast(toast.id)}
              style={{ color: 'var(--text-muted)', cursor: 'pointer' }}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
