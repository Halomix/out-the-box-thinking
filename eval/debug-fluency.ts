import { handleToolCall } from '../src/tool.js';
import { SessionManager } from '../src/session.js';

async function main() {
  const sm = new SessionManager();
  const r1 = await handleToolCall({ action: 'start', problemStatement: 'How should we redesign the authentication system for better security and user experience?' }, sm);
  const sessionId = (r1 as any).sessionId;

  const hatThoughts = [
    'Synthesizing across all prior perspectives reveals a core structural tension. Simplicity and robustness appear contradictory but behavioral approaches dissolve that dichotomy. Reframing the entire paradigm from gatekeeping toward ambient trust reshapes our methodology.',
    'Current baseline metrics show 50000 daily active sessions with 24 hour cookie expiry. OAuth2 adoption sits at 15 percent. Password reset completion averages 3 minutes. Database stores bcrypt hashed credentials with cost factor 12.',
    'Frustrated anxious overwhelmed. Every login prompt feels like punishment. Gut reaction says tear it all down. Angry that we keep piling on complexity instead of respecting people.',
    'Imagine buildings recognizing inhabitants by walking gait rhythm. Continuous ambient verification replaces explicit checkpoint gates. Keyboards learning unique typing cadence fingerprints.',
    'Cryptographic proof of work tied to device entropy. Every interaction generates a unique challenge that only the legitimate owner can solve through accumulated behavioral patterns accumulated over time.',
    'Social graph attestation where trusted contacts vouch for identity through decentralized consensus. Recovery happens through human relationships not security questions. Identity becomes a web of trust rather than a credential.',
    'Biometric reader hardware failures create total lockout scenarios. Third party social provider outages cascade into our downtime. Template storage liability multiplies breach severity exponentially. Vendor dependency introduces single points of catastrophic collapse.',
    'Passwordless eliminates credential stuffing entirely. Support ticket volume for resets drops to zero. Industry recognition as a case study drives brand valuation upward. Conversion funnel friction disappears completely.',
  ];

  for (let i = 0; i < hatThoughts.length; i++) {
    const r = await handleToolCall({ action: 'think', sessionId, thought: hatThoughts[i] }, sm) as any;
    console.log(`Think ${i}: pushback=${r.pushback}, currentHat=${r.currentHat}, status=${r.status}`);
    if (r.pushback) {
      console.log(`  Challenge: ${r.challenge?.slice(0, 150)}`);
    }
  }
}

main().catch(console.error);
