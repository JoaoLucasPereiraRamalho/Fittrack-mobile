export interface UpdateRequiredEvent {
  minAppVersion: string | null;
}

type Listener = (event: UpdateRequiredEvent) => void;

const listeners = new Set<Listener>();

export function onUpdateRequired(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitUpdateRequired(event: UpdateRequiredEvent): void {
  for (const listener of listeners) {
    listener(event);
  }
}
