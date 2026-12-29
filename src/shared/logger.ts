import { EXT_PREFIX } from './constants';

type Level = 'debug' | 'info' | 'warn' | 'error';

export class Logger {
  private constructor(
    private readonly scope: string,
    /** One switch for the root and all its children: the setting is read after they are made. */
    private readonly gate: { enabled: boolean },
  ) {}

  /** Quiet until the "Debug" setting says otherwise; warnings and errors always show. */
  static root(scope: string): Logger {
    return new Logger(scope, { enabled: false });
  }

  setEnabled(v: boolean): void {
    this.gate.enabled = v;
  }

  child(scope: string): Logger {
    return new Logger(`${this.scope}/${scope}`, this.gate);
  }

  debug(...args: unknown[]): void {
    if (this.gate.enabled) this.write('debug', args);
  }
  info(...args: unknown[]): void {
    if (this.gate.enabled) this.write('info', args);
  }
  warn(...args: unknown[]): void {
    this.write('warn', args);
  }
  error(...args: unknown[]): void {
    this.write('error', args);
  }

  private write(level: Level, args: unknown[]): void {
    const tag = `${EXT_PREFIX}[${this.scope}]`;
    // Called on `console` rather than taken off it: a detached method loses its
    // `this`, which unbound-method now reports on the console's typings.
    /* eslint-disable no-console */
    if (level === 'debug') console.debug(tag, ...args);
    else console[level](tag, ...args);
    /* eslint-enable no-console */
  }
}

export const rootLogger = Logger.root('core');
