import { create } from 'zustand';
import { ToastNotification, NotificationType } from '../types/workbench';

interface NotificationStore {
  toasts: ToastNotification[];
  addToast: (
    message: string,
    type?: NotificationType,
    options?: { detail?: string; duration?: number; action?: { label: string; onClick: () => void } }
  ) => void;
  removeToast: (id: string) => void;
}

export const useNotificationStore = create<NotificationStore>((set) => ({
  toasts: [],

  addToast: (message, type = 'info', options) => {
    const id = 'toast_' + Math.random().toString(36).substring(2, 9);
    const duration = options?.duration ?? 4000;
    const newToast: ToastNotification = {
      id,
      message,
      type,
      detail: options?.detail,
      timestamp: Date.now(),
      duration,
      action: options?.action,
    };

    set((state) => ({ toasts: [...state.toasts, newToast] }));

    if (duration > 0) {
      setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
      }, duration);
    }
  },

  removeToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export const notificationService = {
  info: (msg: string, detail?: string) =>
    useNotificationStore.getState().addToast(msg, 'info', { detail }),
  success: (msg: string, detail?: string) =>
    useNotificationStore.getState().addToast(msg, 'success', { detail }),
  warning: (msg: string, detail?: string) =>
    useNotificationStore.getState().addToast(msg, 'warning', { detail }),
  error: (msg: string, detail?: string) =>
    useNotificationStore.getState().addToast(msg, 'error', { detail }),
};
