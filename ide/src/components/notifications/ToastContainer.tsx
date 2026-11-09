import React from 'react';
import { useNotificationStore } from '../../services/notificationService';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { NotificationType } from '../../types/workbench';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useNotificationStore();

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
        bottom: '32px',
        right: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        zIndex: 99999,
        maxWidth: '380px',
      }}
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            border: '1px solid var(--border-primary)',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.4)',
            borderRadius: 'var(--radius-small)',
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            color: 'var(--text-primary)',
            fontSize: '13px',
          }}
          className="animate-fadeIn"
        >
          <div style={{ marginTop: '2px' }}>{getIcon(toast.type)}</div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <div style={{ fontWeight: 500 }}>{toast.message}</div>
            {toast.detail && (
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                {toast.detail}
              </div>
            )}
            {toast.action && (
              <button
                onClick={toast.action.onClick}
                style={{
                  marginTop: '4px',
                  alignSelf: 'flex-start',
                  fontSize: '11px',
                  color: 'var(--accent-primary)',
                  fontWeight: 600,
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
          <button
            onClick={() => removeToast(toast.id)}
            style={{ color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};
