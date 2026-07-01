import type { Hat, HatDefinition } from './types.js';

const DEFAULT_LENGTH_PUSHBACK = "That's too brief to be a real perspective shift. Go deeper — give this hat a full response.";

const definitions: Map<Hat, HatDefinition> = new Map([
  ['white', {
    hat: 'white',
    name: 'Analyst',
    purpose: 'Separate known facts from assumptions. Identify missing data.',
    provocations: [
      'What would change if the opposite of your core assumption were true?',
      'List only what you can prove. Everything else is a guess — label it as one.',
      'What data would make this problem disappear? Does that data exist?',
      'Name one thing you\'re treating as a constraint. Who decided it was one?',
      'What would a skeptical auditor ask you to source?',
      'What are you measuring? What should you be measuring instead?',
      'Which of your facts are actually opinions that everyone agrees on?',
      'If you had to brief someone with zero context, what three facts would you lead with?',
    ],
    minimumTokens: 20,
    lengthPushbackMessage: DEFAULT_LENGTH_PUSHBACK,
  }],
  ['red', {
    hat: 'red',
    name: 'Gut/Intuition',
    purpose: 'Emotional reactions, hunches, discomfort. No justification allowed.',
    provocations: [
      'Ignore logic. What does this problem smell like?',
      'What\'s the thing you\'re not saying because it sounds irrational?',
      'If you had to bet your reputation on one approach right now, which and why?',
      'What part of this makes you uncomfortable? Don\'t explain it — just name it.',
      'First instinct, no editing: what\'s the real problem here?',
      'What would you do if nobody was watching and there were no consequences?',
      'Close your eyes. What\'s the first image that comes to mind about this problem?',
      'If this problem were a weather pattern, what would it be?',
    ],
    minimumTokens: 5,
    lengthPushbackMessage: 'Even a gut reaction needs more than a word. Name the feeling and what triggered it.',
  }],
  ['black', {
    hat: 'black',
    name: 'Devil\'s Advocate',
    purpose: 'Risks, failure modes, unspoken fears, embarrassing scenarios.',
    provocations: [
      'What\'s the failure mode nobody talks about because it\'s embarrassing?',
      'Assume this ships and fails. Write the post-mortem headline.',
      'Who gets hurt by this solution? Not \'nobody\' — think harder.',
      'What\'s the laziest version of this that would still get approved?',
      'In what world does this make the problem worse?',
      'What would a hostile competitor do with this information?',
      'What happens when this works perfectly but at 100x the expected scale?',
      'What\'s the thing you\'re hoping nobody asks about?',
    ],
    minimumTokens: 20,
    lengthPushbackMessage: DEFAULT_LENGTH_PUSHBACK,
  }],
  ['yellow', {
    hat: 'yellow',
    name: 'Optimist',
    purpose: 'Hidden opportunities, unexpected upsides, reframing problems as assets.',
    provocations: [
      'What if this \'problem\' is actually the solution to something else?',
      'What\'s the most exciting version of this that\'s still realistic?',
      'Who would celebrate this change? Why? What do they see that you don\'t?',
      'What becomes possible if this works that wasn\'t possible before?',
      'What adjacent opportunity does this unlock that nobody\'s mentioned?',
      'If this succeeded beyond all expectations, what would that look like?',
      'What\'s the hidden strength in the current situation that everyone is overlooking?',
      'How could this become a competitive advantage instead of just a fix?',
    ],
    minimumTokens: 20,
    lengthPushbackMessage: DEFAULT_LENGTH_PUSHBACK,
  }],
  ['green', {
    hat: 'green',
    name: 'Provocateur',
    purpose: 'Wild alternatives, impossible ideas, constraint removal.',
    provocations: [
      'How would this be solved if technology didn\'t exist?',
      'Combine this problem with something completely unrelated. What happens?',
      'What\'s the most absurd solution you can think of? Now find the kernel of truth in it.',
      'Remove the biggest constraint. What do you build now?',
      'How would a 5-year-old solve this? A comedian? A civil engineer?',
      'What if you had to solve this in 5 minutes? What would you skip?',
      'What\'s the exact opposite of the obvious solution? Does it have any merit?',
      'If money, time, and physics were not constraints, what would you do?',
    ],
    minimumTokens: 20,
    lengthPushbackMessage: DEFAULT_LENGTH_PUSHBACK,
  }],
  ['blue', {
    hat: 'blue',
    name: 'Meta/Process',
    purpose: 'Step back from content. Which perspective is being ignored? What\'s the real question?',
    provocations: [
      'Which hat\'s thinking are you most tempted to ignore? That\'s the one that matters.',
      'Restate the original problem. Has it changed? Should it?',
      'State what problem you\'ve been solving. Now ask: is that the right problem?',
      'What question hasn\'t been asked yet?',
      'If you had to throw away everything so far and keep one insight, which?',
      'Which perspective has been the weakest so far? Why?',
      'What would change if you framed this as an opportunity instead of a problem?',
      'Are you solving the problem or managing the symptoms?',
    ],
    framingProvocations: [
      'Before anything else: what is the actual question here?',
      'What are you really trying to achieve? Not the task — the outcome.',
      'Who cares about this problem and why? Start there.',
      'What would "solved" look like? Be specific.',
      'What\'s the scope? What\'s explicitly out of scope?',
      'Is this one problem or several problems wearing a trench coat?',
      'What has already been tried? What happened?',
      'If you could only ask one question about this problem, what would it be?',
    ],
    minimumTokens: 10,
    lengthPushbackMessage: DEFAULT_LENGTH_PUSHBACK,
  }],
]);

export function getHatDefinition(hat: Hat): HatDefinition {
  const def = definitions.get(hat);
  if (!def) {
    throw new Error(`Unknown hat: ${hat}`);
  }
  return def;
}

export function getHatDefinitions(): Map<Hat, HatDefinition> {
  const copy = new Map<Hat, HatDefinition>();
  for (const [hat, def] of definitions) {
    copy.set(hat, {
      ...def,
      provocations: [...def.provocations],
      framingProvocations: def.framingProvocations ? [...def.framingProvocations] : undefined,
    });
  }
  return copy;
}
