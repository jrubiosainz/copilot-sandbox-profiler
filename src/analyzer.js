const fs = require('node:fs');
const path = require('node:path');

// Known command-to-domain mappings
const NETWORK_COMMANDS = {
  'npm install': ['registry.npmjs.org'],
  'npm ci': ['registry.npmjs.org'],
  'npm audit': ['registry.npmjs.org'],
  'npm publish': ['registry.npmjs.org'],
  'npx': ['registry.npmjs.org'],
  'yarn install': ['registry.yarnpkg.com', 'registry.npmjs.org'],
  'yarn add': ['registry.yarnpkg.com', 'registry.npmjs.org'],
  'pnpm install': ['registry.npmjs.org'],
  'pnpm add': ['registry.npmjs.org'],
  'pip install': ['pypi.org', 'files.pythonhosted.org'],
  'pip download': ['pypi.org', 'files.pythonhosted.org'],
  'poetry install': ['pypi.org'],
  'cargo install': ['crates.io', 'static.crates.io'],
  'cargo build': ['crates.io', 'static.crates.io'],
  'go get': ['proxy.golang.org', 'sum.golang.org'],
  'go mod download': ['proxy.golang.org'],
  'git clone': ['github.com', 'gitlab.com'],
  'git fetch': ['github.com', 'gitlab.com'],
  'git pull': ['github.com', 'gitlab.com'],
  'git push': ['github.com', 'gitlab.com'],
  'gh pr': ['api.github.com'],
  'gh issue': ['api.github.com'],
  'gh api': ['api.github.com'],
  'gh repo': ['api.github.com'],
  'curl': [],  // dynamic
  'wget': [],  // dynamic
  'docker pull': ['registry-1.docker.io', 'auth.docker.io'],
  'docker build': ['registry-1.docker.io'],
  'dotnet restore': ['api.nuget.org'],
  'dotnet add': ['api.nuget.org'],
  'composer install': ['packagist.org', 'repo.packagist.org'],
  'gem install': ['rubygems.org'],
  'bundle install': ['rubygems.org']
};

// Risk classification for known domains
const DOMAIN_RISK = {
  'registry.npmjs.org': { level: 'LOW', reason: 'package registry, read-only' },
  'registry.yarnpkg.com': { level: 'LOW', reason: 'package registry, read-only' },
  'pypi.org': { level: 'LOW', reason: 'package registry, read-only' },
  'files.pythonhosted.org': { level: 'LOW', reason: 'package downloads' },
  'crates.io': { level: 'LOW', reason: 'Rust registry' },
  'proxy.golang.org': { level: 'LOW', reason: 'Go module proxy' },
  'github.com': { level: 'LOW', reason: 'git operations' },
  'api.github.com': { level: 'LOW', reason: 'GitHub API' },
  'gitlab.com': { level: 'LOW', reason: 'git operations' },
  'registry-1.docker.io': { level: 'MEDIUM', reason: 'container registry, executes images' },
  'api.nuget.org': { level: 'LOW', reason: '.NET package registry' },
  'rubygems.org': { level: 'LOW', reason: 'Ruby gems registry' },
  'packagist.org': { level: 'LOW', reason: 'PHP package registry' }
};

function extractCommands(sessionData) {
  const commands = [];

  if (Array.isArray(sessionData.messages)) {
    for (const msg of sessionData.messages) {
      if (msg.role === 'assistant' && msg.toolCalls) {
        for (const call of msg.toolCalls) {
          if (call.type === 'terminal' || call.type === 'command') {
            commands.push(call.command || call.input);
          }
        }
      }
      // Also check for terminal output blocks
      if (msg.terminalCommands) {
        commands.push(...msg.terminalCommands);
      }
    }
  }

  // Handle flat command arrays (simpler format)
  if (Array.isArray(sessionData.commands)) {
    commands.push(...sessionData.commands);
  }

  return commands.filter(Boolean);
}

function matchCommand(cmd) {
  const normalized = cmd.trim().toLowerCase();

  for (const [pattern, domains] of Object.entries(NETWORK_COMMANDS)) {
    if (normalized.startsWith(pattern) || normalized.includes(pattern)) {
      // For curl/wget, extract domain from URL
      if ((pattern === 'curl' || pattern === 'wget') && domains.length === 0) {
        const urlMatch = cmd.match(/https?:\/\/([^\/\s]+)/);
        if (urlMatch) return [urlMatch[1]];
        return [];
      }
      return domains;
    }
  }
  return [];
}

function loadSessions(options) {
  const sessions = [];

  if (options.file) {
    const content = fs.readFileSync(options.file, 'utf-8');
    sessions.push(JSON.parse(content));
  } else if (options.sessions) {
    const dir = options.sessions;
    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
      for (const file of files) {
        const content = fs.readFileSync(path.join(dir, file), 'utf-8');
        try { sessions.push(JSON.parse(content)); } catch {}
      }
    }
  } else {
    // Try default VS Code session locations
    const home = process.env.HOME || process.env.USERPROFILE;
    const defaults = [
      path.join(home, '.vscode', 'sessions'),
      path.join(home, '.config', 'Code', 'User', 'sessions'),
      path.join(home, 'Library', 'Application Support', 'Code', 'User', 'sessions')
    ];
    for (const dir of defaults) {
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
        for (const file of files.slice(0, 50)) {
          const content = fs.readFileSync(path.join(dir, file), 'utf-8');
          try { sessions.push(JSON.parse(content)); } catch {}
        }
        break;
      }
    }
  }

  // If no sessions found, use demo data
  if (sessions.length === 0) {
    sessions.push(getDemoSession());
  }

  return sessions;
}

function getDemoSession() {
  return {
    commands: [
      'npm install express',
      'git fetch origin',
      'npm audit',
      'cat package.json',
      'mkdir -p src',
      'git clone https://github.com/example/repo.git',
      'pip install requests flask',
      'echo "hello"',
      'npm ci',
      'gh pr create --title "feat: add endpoint"',
      'curl https://api.example.com/health',
      'ls -la',
      'docker pull node:20-alpine',
      'go get github.com/gorilla/mux',
      'git push origin main',
      'cargo build',
      'dotnet restore'
    ]
  };
}

async function analyze(options) {
  const sessions = loadSessions(options);
  const allCommands = [];

  for (const session of sessions) {
    allCommands.push(...extractCommands(session));
  }

  const domainMap = {};
  let networkCommands = 0;

  for (const cmd of allCommands) {
    const domains = matchCommand(cmd);
    if (domains.length > 0) {
      networkCommands++;
      for (const domain of domains) {
        if (!domainMap[domain]) {
          domainMap[domain] = { commands: [], hits: 0 };
        }
        const shortCmd = cmd.split(' ').slice(0, 2).join(' ');
        if (!domainMap[domain].commands.includes(shortCmd)) {
          domainMap[domain].commands.push(shortCmd);
        }
        domainMap[domain].hits++;
      }
    }
  }

  const suggestedDomains = Object.keys(domainMap).sort((a, b) =>
    domainMap[b].hits - domainMap[a].hits
  );

  const riskAssessments = suggestedDomains.map(domain => {
    const known = DOMAIN_RISK[domain];
    return {
      domain,
      level: known ? known.level : 'UNKNOWN',
      reason: known ? known.reason : 'not in known-safe database'
    };
  });

  return {
    totalCommands: allCommands.length,
    networkCommands,
    domainMap,
    suggestedDomains,
    riskAssessments
  };
}

module.exports = { analyze, matchCommand, NETWORK_COMMANDS, DOMAIN_RISK };
