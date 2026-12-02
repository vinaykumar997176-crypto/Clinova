const { spawn } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const services = [
  { name: 'backend', args: ['--prefix', 'backend', 'start'] },
  { name: 'frontend', args: ['--prefix', 'frontend', 'start'] }
];

const children = [];
let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

let activeCount = services.length;

for (const service of services) {
  const child = spawn(npmCommand, service.args, {
    cwd: rootDir,
    stdio: 'inherit'
  });

  children.push(child);

  child.on('exit', (code, signal) => {
    activeCount -= 1;
    if (!shuttingDown && code !== 0 && !signal) {
      console.error(`[${service.name}] exited with code ${code}.`);
      if (service.name === 'backend' && activeCount > 0) {
        console.error('[start] Frontend remains available at http://localhost:4173.');
      }
    }
    if (activeCount === 0) {
      process.exitCode = shuttingDown ? 0 : (code || 0);
    }
  });
}
