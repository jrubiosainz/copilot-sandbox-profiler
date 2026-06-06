#!/usr/bin/env node

const { parseArgs } = require('node:util');
const { analyze } = require('./analyzer');
const { generateConfig } = require('./config-generator');
const { watch } = require('./watcher');

const args = process.argv.slice(2);
const command = args[0];

const commands = {
  analyze: {
    description: 'Analyze session logs for network-dependent commands',
    run: async () => {
      const { values } = parseArgs({
        args: args.slice(1),
        options: {
          sessions: { type: 'string', short: 's' },
          file: { type: 'string', short: 'f' },
          verbose: { type: 'boolean', short: 'v', default: false }
        }
      });
      const result = await analyze(values);
      printReport(result);
    }
  },
  config: {
    description: 'Generate allowedDomains configuration',
    run: async () => {
      const { values } = parseArgs({
        args: args.slice(1),
        options: {
          format: { type: 'string', default: 'vscode' },
          output: { type: 'string', short: 'o' },
          trust: { type: 'string', default: 'conservative' }
        }
      });
      const result = await analyze({});
      const config = generateConfig(result, values);
      if (values.output) {
        const fs = require('node:fs');
        fs.writeFileSync(values.output, JSON.stringify(config, null, 2));
        console.log(`Config written to ${values.output}`);
      } else {
        console.log(JSON.stringify(config, null, 2));
      }
    }
  },
  watch: {
    description: 'Watch a live agent session for network calls',
    run: async () => {
      const { values } = parseArgs({
        args: args.slice(1),
        options: {
          pid: { type: 'string' },
          duration: { type: 'string', default: '60' }
        }
      });
      await watch(values);
    }
  }
};

function printReport(result) {
  console.log('\nNetwork Profile Summary');
  console.log('=======================\n');
  console.log(`Commands analyzed: ${result.totalCommands}`);
  console.log(`Network-dependent: ${result.networkCommands} (${((result.networkCommands / result.totalCommands) * 100).toFixed(1)}%)\n`);

  console.log('Domain Map:');
  for (const [domain, info] of Object.entries(result.domainMap)) {
    const cmds = info.commands.join(', ');
    console.log(`  ${domain.padEnd(25)} -> ${cmds} (${info.hits} hits)`);
  }

  console.log('\nSuggested allowedDomains:');
  console.log(`  ${JSON.stringify(result.suggestedDomains)}`);

  console.log('\nRisk Assessment:');
  for (const assessment of result.riskAssessments) {
    console.log(`  ${assessment.level.padEnd(4)} - ${assessment.domain} (${assessment.reason})`);
  }
  console.log('');
}

if (!command || !commands[command]) {
  console.log('copilot-sandbox-profiler - Profile agent network dependencies\n');
  console.log('Usage: copilot-sandbox-profiler <command> [options]\n');
  console.log('Commands:');
  for (const [name, cmd] of Object.entries(commands)) {
    console.log(`  ${name.padEnd(12)} ${cmd.description}`);
  }
  process.exit(0);
}

commands[command].run().catch(err => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
