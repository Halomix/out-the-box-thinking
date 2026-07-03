import { checkLLM, getProviderInfo } from './llm-client.js';
import { getProblems } from './problems.js';
import { bareModelArm } from './arms/bare-model.js';

async function main() {
  const status = await checkLLM();
  console.log('LLM:', status.ok, status.provider, status.model);
  if (!status.ok) { console.error('LLM not available'); process.exit(1); }

  const p = getProblems('train');
  console.log('Train problems:', p.length);
  console.log('First:', p[0].id, p[0].category);

  console.log('Smoke test: bare-model arm on first problem...');
  const start = Date.now();
  const result = await bareModelArm.run(p[0], 0);
  const elapsed = (Date.now() - start) / 1000;
  console.log(`Time: ${elapsed.toFixed(1)}s`);
  console.log('Result arm:', result.armName);
  console.log('Synthesis length:', result.synthesis?.length);
  console.log('First 200 chars:', result.synthesis?.slice(0, 200));
}

main().catch(e => { console.error(e); process.exit(1); });
