import type { MascotEventKey, MascotExpression } from '../types/diary';

/** Legacy mood aliases preserved for backward compatibility */
export type CompanionMood =
  | MascotExpression
  | 'oops'
  | 'party'
  | 'shy'
  | 'music'
  | 'cheer';

export interface CompanionEvent {
  mood?: CompanionMood;
  expression?: MascotExpression;
  eventKey?: MascotEventKey;
  message?: string;
  popCracker?: boolean;
  hopToCenter?: boolean;
  /** If true, change expression without showing a speech bubble */
  silent?: boolean;
}

export function resolveMascotExpression(
  input?: MascotExpression | CompanionMood
): MascotExpression {
  switch (input) {
    case 'idle':
    case 'happy':
    case 'thinking':
    case 'confused':
    case 'surprised':
    case 'sleeping':
    case 'crying':
    case 'celebrating':
      return input;
    case 'oops':
      return 'confused';
    case 'party':
    case 'cheer':
      return 'celebrating';
    case 'shy':
      return 'surprised';
    case 'music':
      return 'happy';
    default:
      return 'idle';
  }
}

type Listener = (event: CompanionEvent) => void;

const listeners = new Set<Listener>();

export function emitCompanion(event: CompanionEvent): void {
  listeners.forEach((fn) => fn(event));
}

export function subscribeCompanion(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
