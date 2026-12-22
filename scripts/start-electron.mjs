import { spawn } from 'node:child_process';
import path from 'node:path';

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const electronBin = path.resolve(
  process.cwd(),
  process.platform === 'win32'
    ? 'node_modules/.bin/electron.cmd'
    : 'node_modules/.bin/electron',
);

const child = spawn(electronBin, ['.'], {
  stdio: 'inherit',
  env,
  shell: process.platform === 'win32',
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

