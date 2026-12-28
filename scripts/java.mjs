// The Firestore emulator needs Java 21 or newer. Use one already on this computer.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
export function envWithJava() {
  const bins = ['/opt/homebrew/opt/openjdk/bin', '/usr/local/opt/openjdk/bin', process.env.JAVA_HOME && path.join(process.env.JAVA_HOME, 'bin'), ''].filter((b) => b !== undefined);
  for (const bin of bins) {
    const java = bin ? path.join(bin, 'java') : 'java';
    if (bin && !existsSync(java)) continue;
    try {
      const major = Number(/(\d+)/.exec(execFileSync(java, ['--version'], { encoding: 'utf8' }))?.[1]);
      if (major >= 21) return { ...process.env, PATH: bin ? `${bin}${path.delimiter}${process.env.PATH}` : process.env.PATH };
    } catch { /* try the next one */ }
  }
  throw new Error('Java 21 or newer is needed to run the local database.');
}
