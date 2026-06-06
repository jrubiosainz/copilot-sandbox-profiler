const { matchCommand } = require('./analyzer');

async function watch(options) {
  const duration = parseInt(options.duration || '60', 10);
  console.log(`Watching for network-dependent commands (${duration}s)...`);
  console.log('Press Ctrl+C to stop early.\n');

  // In a real implementation, this would attach to a running agent process
  // via ptrace/strace (Linux) or dtrace (macOS) to intercept network syscalls.
  // For this PoC, we simulate by reading stdin for commands.

  const readline = require('node:readline');
  const rl = readline.createInterface({ input: process.stdin });

  const detected = [];

  console.log('Enter commands to profile (one per line):');
  console.log('---');

  rl.on('line', (line) => {
    const domains = matchCommand(line);
    if (domains.length > 0) {
      console.log(`  [NET] ${line} -> ${domains.join(', ')}`);
      detected.push({ command: line, domains });
    } else {
      console.log(`  [LOCAL] ${line}`);
    }
  });

  const timeout = setTimeout(() => {
    rl.close();
  }, duration * 1000);

  rl.on('close', () => {
    clearTimeout(timeout);
    console.log(`\n--- Watch complete ---`);
    console.log(`Detected ${detected.length} network-dependent commands.`);
    if (detected.length > 0) {
      const allDomains = [...new Set(detected.flatMap(d => d.domains))];
      console.log(`Domains: ${JSON.stringify(allDomains)}`);
    }
  });
}

module.exports = { watch };
