// Types for /lib/store.js (plain JavaScript, loaded outside the bundle). Only what the React screens use.
export function publish(next: unknown): void;
export function getSnapshot(): unknown;
export function subscribe(listener: () => void): () => void;
export function provide(name: string, handler: (...args: never[]) => unknown): void;
export function act(name: string, ...args: unknown[]): unknown;
