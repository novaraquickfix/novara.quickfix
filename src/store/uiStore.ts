import { create } from 'zustand';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  variant?: 'success' | 'info' | 'warning';
}

interface UiState {
  inActiveChat: boolean;
  setInActiveChat: (inActiveChat: boolean) => void;
  toast: ToastItem | null;
  notify: (title: string, message?: string, variant?: ToastItem['variant']) => void;
  clearToast: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useUiStore = create<UiState>((set) => ({
  inActiveChat: false,
  setInActiveChat: (inActiveChat) => set({ inActiveChat }),
  toast: null,
  notify: (title, message, variant = 'success') => {
    if (toastTimer) clearTimeout(toastTimer);
    const id = `toast-${Date.now()}`;
    set({ toast: { id, title, message, variant } });
    toastTimer = setTimeout(() => {
      set((s) => (s.toast?.id === id ? { toast: null } : s));
    }, 3000);
  },
  clearToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },
}));
