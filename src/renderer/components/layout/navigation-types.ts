export interface NotifyAction {
  label: string;
  run: () => void;
}

export type Notify = (msg: string, kind?: 'success' | 'error', action?: NotifyAction) => void;
