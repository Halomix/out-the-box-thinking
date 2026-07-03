import { checkLLM, getProviderInfo, llmGenerate } from './llm-client.js';

async function main() {
  const status = await checkLLM();
  if (!status.ok) throw new Error(`LLM not available (${status.provider}/${status.model})`);

  const provider = getProviderInfo();
  const response = await llmGenerate(
    'Rate this response on USEFULNESS (1-10) and NOVELTY (1-10).\n\nResponse: Implement redundancy.\n\nFormat:\nUSEFULNESS: <number>\nNOVELTY: <number>',
    {
      system: 'You are an objective evaluator. Respond only in the specified format.',
      temperature: 0.3,
      maxTokens: 200,
    },
  );

  console.log('Provider:', `${provider.provider}/${provider.model}`);
  console.log('Response:', response);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
