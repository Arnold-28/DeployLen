import { env } from '../config/env.js';

export function getNotificationConfig() {
  return {
    slackConfigured: Boolean(env.SLACK_WEBHOOK_URL),
    discordConfigured: Boolean(env.DISCORD_WEBHOOK_URL),
  };
}

function buildIncidentUrl(incidentId) {
  const base = (env.APP_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');
  return `${base}/incidents/${incidentId}`;
}

function buildSlackPayload({ incident, service, incidentUrl }) {
  const corr = incident.correlation;
  const deploymentText = corr?.deployment
    ? `Possible recent deployment match: *${corr.deployment.version}* (${corr.deltaMinutes} min prior — heuristic lead, not proven root cause)`
    : 'No recent successful deployment matched within the correlation window.';

  return {
    text: `[CRITICAL] ${incident.incidentKey}: ${incident.title} (${service.name} / ${incident.environment})`,
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: `🚨 Critical Incident Opened: ${incident.incidentKey}`,
          emoji: true,
        },
      },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Title:*\n${incident.title}` },
          { type: 'mrkdwn', text: `*Service:*\n${service.name} (\`${service.slug}\`)` },
          { type: 'mrkdwn', text: `*Environment:*\n${incident.environment}` },
          { type: 'mrkdwn', text: `*Severity:*\n${incident.severity.toUpperCase()}` },
        ],
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: deploymentText,
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'Investigate in DeployLens' },
            url: incidentUrl,
            style: 'danger',
          },
        ],
      },
    ],
  };
}

function buildDiscordPayload({ incident, service, incidentUrl }) {
  const corr = incident.correlation;
  const correlationField = corr?.deployment
    ? `${corr.deployment.version} (${corr.deltaMinutes} min prior — heuristic lead)`
    : 'No recent deployment match';

  return {
    content: `🚨 Critical incident **${incident.incidentKey}** opened on **${service.name}** (${incident.environment})`,
    embeds: [
      {
        title: `${incident.incidentKey}: ${incident.title}`,
        url: incidentUrl,
        description: incident.summary || 'Critical alert triggered in DeployLens.',
        color: 0xef4444,
        fields: [
          { name: 'Service', value: `${service.name} (\`${service.slug}\`)`, inline: true },
          { name: 'Environment', value: incident.environment, inline: true },
          { name: 'Severity', value: incident.severity.toUpperCase(), inline: true },
          { name: 'Possible Deployment Match', value: correlationField, inline: false },
        ],
        timestamp: new Date(incident.openedAt || Date.now()).toISOString(),
        footer: {
          text: 'DeployLens · Heuristic correlation, not proven root cause',
        },
      },
    ],
  };
}

async function postWebhook(url, payload, channelName) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) {
      return { sent: false, channel: channelName, error: `HTTP ${response.status}` };
    }
    return { sent: true, channel: channelName, error: null };
  } catch (err) {
    return {
      sent: false,
      channel: channelName,
      error: err?.name === 'AbortError' ? 'Timeout (5s)' : err?.message || 'Request failed',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function notifyCriticalIncident({ incident, service }) {
  if (!incident || incident.severity !== 'critical') {
    return { attempted: false, results: [] };
  }

  const slackUrl = env.SLACK_WEBHOOK_URL;
  const discordUrl = env.DISCORD_WEBHOOK_URL;

  if (!slackUrl && !discordUrl) {
    return { attempted: false, results: [] };
  }

  const incidentUrl = buildIncidentUrl(incident._id);
  const tasks = [];

  if (slackUrl) {
    tasks.push(postWebhook(slackUrl, buildSlackPayload({ incident, service, incidentUrl }), 'slack'));
  }
  if (discordUrl) {
    tasks.push(
      postWebhook(discordUrl, buildDiscordPayload({ incident, service, incidentUrl }), 'discord')
    );
  }

  const results = await Promise.all(tasks);
  return { attempted: true, results };
}

