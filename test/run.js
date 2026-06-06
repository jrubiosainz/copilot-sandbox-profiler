const { analyze, matchCommand } = require('../src/analyzer');
const { generateConfig } = require('../src/config-generator');

let passed = 0;
let failed = 0;

function assert(condition, msg) {
  if (condition) { passed++; console.log(`  PASS: ${msg}`); }
  else { failed++; console.log(`  FAIL: ${msg}`); }
}

console.log('Test: matchCommand');
assert(matchCommand('npm install express').includes('registry.npmjs.org'), 'npm install -> npmjs');
assert(matchCommand('git fetch origin').includes('github.com'), 'git fetch -> github');
assert(matchCommand('echo hello').length === 0, 'echo -> no network');
assert(matchCommand('curl https://api.example.com/v1').includes('api.example.com'), 'curl extracts domain');
assert(matchCommand('pip install flask').includes('pypi.org'), 'pip -> pypi');
assert(matchCommand('ls -la').length === 0, 'ls -> no network');
assert(matchCommand('gh pr create --title "test"').includes('api.github.com'), 'gh pr -> api.github');

console.log('\nTest: analyze (demo data)');
(async () => {
  const result = await analyze({});
  assert(result.totalCommands > 0, `total commands: ${result.totalCommands}`);
  assert(result.networkCommands > 0, `network commands: ${result.networkCommands}`);
  assert(result.suggestedDomains.length > 0, `domains found: ${result.suggestedDomains.length}`);
  assert(result.riskAssessments.length > 0, 'risk assessments generated');

  console.log('\nTest: generateConfig');
  const config = generateConfig(result, { format: 'vscode', trust: 'conservative' });
  assert(config['chat.agent.sandbox.allowedDomains'].length > 0, 'config has domains');
  assert(!config['chat.agent.sandbox.allowedDomains'].includes('registry-1.docker.io'),
    'conservative excludes MEDIUM risk');

  const permissive = generateConfig(result, { format: 'vscode', trust: 'permissive' });
  assert(permissive['chat.agent.sandbox.allowedDomains'].length >= config['chat.agent.sandbox.allowedDomains'].length,
    'permissive >= conservative');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
})();
