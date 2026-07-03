import { checkLLM } from './llm-client.js';
import { getProblems } from './problems.js';
import { manualSixHatsArm } from './arms/manual-six-hats.js';
import { thisToolArm } from './arms/this-tool.js';
import { scoreResult } from './scorers.js';

async function main() {
  const status = await checkLLM();
  if (!status.ok) { console.error('LLM not available'); process.exit(1); }
  console.log('LLM OK:', status.provider, status.model);

  const p = getProblems('train')[0];
  console.log('\n--- Testing manual-six-hats arm ---');
  const start1 = Date.now();
  const mhResult = await manualSixHatsArm.run(p, 0);
  console.log(`Time: ${((Date.now()-start1)/1000).toFixed(1)}s`);
  console.log('Hat count:', mhResult.hatResponses.length);
  console.log('Synthesis length:', mhResult.synthesis?.length);

  console.log('\n--- Testing this-tool arm ---');
  const start2 = Date.now();
  const ttResult = await thisToolArm.run(p, 0);
  console.log(`Time: ${((Date.now()-start2)/1000).toFixed(1)}s`);
  console.log('Hat count:', ttResult.hatResponses.length);
  console.log('Synthesis length:', ttResult.synthesis?.length);

  console.log('\n--- Scoring both ---');
  const mhScores = await scoreResult(mhResult);
  const ttScores = await scoreResult(ttResult);
  console.log('Manual-six-hats scores:', JSON.stringify(mhScores, null, 2));
  console.log('This-tool scores:', JSON.stringify(ttScores, null, 2));
}

main().catch(e => { console.error(e); process.exit(1); });
