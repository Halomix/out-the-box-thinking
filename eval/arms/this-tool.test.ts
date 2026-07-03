import { beforeEach, describe, expect, test, vi } from 'vitest';

let longIndex = 0;
const filler = [
  'cascading liability exposure vendor outage rollback alert fatigue reconciliation timeout degraded authorization settlement queue',
  'invoice metrics audit logs threshold baseline transaction sampling ownership dashboard evidence gap latency profile',
  'anxious merchant distrust embarrassment fatigue panic reputation frustration hesitation morale customer impatience support overload',
  'resilience confidence retention upside moat reliability premium trust expansion modernization learning capability option value',
  'escrow staging authorization capture reconciliation reserve marketplace broker delayed fulfillment settlement lane exception desk',
  'immune detector quarantine antibody adaptation circuit breaker contagion isolation recovery drill anomaly response inoculation',
  'runbook facilitator checkpoint sequencing owner cadence decision register scope boundary experiment governance synthesis closure',
  'redundancy telemetry graceful degradation fallback ownership rehearsal validation staged rollout monitoring rollback practice',
  'budget starvation rehearsal skip metric blindness edge neglect ownership drift coordination breakdown alert fatigue stale assumptions',
];
const long = (topic: string) => `${topic}. ${filler[longIndex++ % filler.length]}`;

// The test problem has no category keywords, so hat order is the default:
// blue, white, red, green, black, yellow. Green gets three too-short answers
// (exhausting pushback retries) and recovers via the arm's numbered fallback.
const buildResponses = () => [
  long('Blue hat frames the real question, scope boundaries, decision owner, and what solved would look like'),
  long('White hat lists measurable facts, traffic volume, payment failure rates, incident history, dependency ownership, recovery time, and missing evidence'),
  long('Red hat captures stakeholder anxiety, executive pressure, support team fatigue, merchant trust, and customer frustration'),
  'too short',
  'still too short',
  'short again',
  long('Black hat identifies the most serious operational risks, outage scenarios, rollback hazards, customer harm, and observability gaps'),
  long('Yellow hat highlights resilience benefits, faster recovery, stronger confidence, better merchant retention, and cleaner engineering ownership'),
  long('The draft synthesis proposes staged settlement, redundant processing paths, and telemetry driven rollback planning'),
  long('The pre-mortem says this could fail if teams underfund testing, ignore edge cases, skip drills, or misread recovery metrics'),
  long('The synthesis combines redundancy, graceful degradation, telemetry, rollback planning, and ownership into a practical response'),
  '[{"claim":"Payment resilience requires redundant processing paths.","sourceHat":"blue","falsifiable":true,"status":"unchecked"}]',
];

const responses: string[] = [];

vi.mock('../llm-client.js', () => ({
  llmChat: vi.fn(async () => responses.shift() ?? long('Fallback response')),
  getProviderInfo: vi.fn(() => ({ provider: 'mock', model: 'mock-model' })),
}));

interface SummaryMetadata {
  synthesis: string;
}

function isSummaryMetadata(value: unknown): value is SummaryMetadata {
  return typeof value === 'object'
    && value !== null
    && 'synthesis' in value
    && typeof (value as { synthesis?: unknown }).synthesis === 'string';
}

describe('this-tool eval arm', () => {
  beforeEach(() => {
    longIndex = 0;
    responses.splice(0, responses.length, ...buildResponses());
  });

  test('recovers with a fallback numbered idea list when Green Hat responses keep failing gates', async () => {
    const { thisToolArm } = await import('./this-tool.js');

    const result = await thisToolArm.run({
      id: 'risk-test',
      category: 'risk',
      text: 'A payment platform has a single point of failure that could interrupt high-value daily transaction processing.',
    }, 0);

    expect(result.synthesis).toContain('synthesis combines');
    expect(isSummaryMetadata(result.metadata.summary)).toBe(true);
    if (isSummaryMetadata(result.metadata.summary)) {
      expect(result.metadata.summary.synthesis).toBe(result.synthesis);
    }
  });
});
