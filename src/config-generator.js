const { DOMAIN_RISK } = require('./analyzer');

function generateConfig(analysisResult, options = {}) {
  const { format = 'vscode', trust = 'conservative' } = options;

  let domains = filterByTrust(analysisResult.suggestedDomains, trust);

  if (format === 'vscode') {
    return {
      "chat.agent.sandbox.allowedDomains": domains,
      "chat.agent.sandbox.retryWithAllowNetworkRequests": true,
      "_meta": {
        "generatedBy": "copilot-sandbox-profiler",
        "trustLevel": trust,
        "analyzedCommands": analysisResult.totalCommands,
        "networkDependent": analysisResult.networkCommands
      }
    };
  }

  if (format === 'patch') {
    return {
      "chat.agent.sandbox.allowedDomains": domains
    };
  }

  if (format === 'json') {
    return { domains, trust, analysis: analysisResult };
  }

  return { domains };
}

function filterByTrust(domains, trust) {
  if (trust === 'permissive') return domains;

  if (trust === 'conservative') {
    return domains.filter(d => {
      const risk = DOMAIN_RISK[d];
      return risk && risk.level === 'LOW';
    });
  }

  // moderate: LOW + MEDIUM
  return domains.filter(d => {
    const risk = DOMAIN_RISK[d];
    return risk && (risk.level === 'LOW' || risk.level === 'MEDIUM');
  });
}

module.exports = { generateConfig };
