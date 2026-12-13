declare module 'proper-lockfile' {
  interface LockOptions {
    stale?: number;
    retries?: number | { retries: number; minTimeout?: number; maxTimeout?: number };
    update?: number;
  }
  type Release = () => Promise<void>;
  function lock(file: string, options?: LockOptions): Promise<Release>;
  function unlock(file: string, options?: LockOptions): Promise<void>;
  function check(file: string, options?: LockOptions): Promise<boolean>;
  export { lock, unlock, check };
}
