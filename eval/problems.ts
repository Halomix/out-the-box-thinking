/**
 * Eval problem battery: 30 problems across 5 categories, split 20 train / 10 held-out.
 * 4 train + 2 held-out per category.
 *
 * Categories map to the server's categorizeProblem() output:
 *   risk, creative, analytical, interpersonal, default
 */

export type ProblemCategory = 'risk' | 'creative' | 'analytical' | 'interpersonal' | 'default';

export interface Problem {
  id: string;
  text: string;
  category: ProblemCategory;
  split: 'train' | 'heldout';
}

export const PROBLEMS: Problem[] = [
  // === risk (4 train + 2 held-out) ===
  { id: 'risk-t1', text: 'Our payment system has a single point of failure and we process $2M/day. How do we reduce the risk of a catastrophic outage without a full rewrite?', category: 'risk', split: 'train' },
  { id: 'risk-t2', text: 'We are about to ship a feature that handles user PII. What are the security vulnerabilities and compliance risks we should worry about?', category: 'risk', split: 'train' },
  { id: 'risk-t3', text: 'A key supplier is showing signs of financial instability. How do we prepare for the threat of them going under without damaging the relationship?', category: 'risk', split: 'train' },
  { id: 'risk-t4', text: 'Our cloud infrastructure has no disaster recovery plan. What is the danger of downtime and how do we secure our systems against a regional outage?', category: 'risk', split: 'train' },
  { id: 'risk-h1', text: 'We are about to launch an autonomous drone fleet over populated areas. What safety and breach risks need to be mitigated before we fly?', category: 'risk', split: 'heldout' },
  { id: 'risk-h2', text: 'A zero-day vulnerability was just disclosed in a library we use. How do we assess the threat and secure our systems before it is exploited?', category: 'risk', split: 'heldout' },

  // === creative (4 train + 2 held-out) ===
  { id: 'cre-t1', text: 'Design a new way for people to discover music that does not rely on algorithms or curated playlists.', category: 'creative', split: 'train' },
  { id: 'cre-t2', text: 'Invent a novel public transportation concept for a city with extreme weather that reimagines how people move.', category: 'creative', split: 'train' },
  { id: 'cre-t3', text: 'Create an innovative approach to reducing food waste in restaurants that goes beyond composting or donation.', category: 'creative', split: 'train' },
  { id: 'cre-t4', text: 'Brainstorm a new format for online education that would make learning feel less like a lecture and more like an adventure.', category: 'creative', split: 'train' },
  { id: 'cre-h1', text: 'Design a completely new type of playground that reimagines how children explore and create their own games.', category: 'creative', split: 'heldout' },
  { id: 'cre-h2', text: 'Imagine a new form of interactive storytelling that blends a novel with real-world exploration. How would it work?', category: 'creative', split: 'heldout' },

  // === analytical (4 train + 2 held-out) ===
  { id: 'ana-t1', text: 'Our API response times have degraded by 40% over the last month. How do we debug the performance issue and optimize the architecture?', category: 'analytical', split: 'train' },
  { id: 'ana-t2', text: 'We need to migrate a monolithic application to microservices. How do we analyze the dependencies and scale the migration safely?', category: 'analytical', split: 'train' },
  { id: 'ana-t3', text: 'Our data pipeline is producing inconsistent analytics. How do we measure where the data drift is happening and refactor the pipeline?', category: 'analytical', split: 'train' },
  { id: 'ana-t4', text: 'A database is hitting scaling limits at peak traffic. How do we analyze the query patterns and architect a solution that scales to 10x?', category: 'analytical', split: 'train' },
  { id: 'ana-h1', text: 'Our ML model accuracy has dropped 15% in production. How do we measure the feature drift, debug the architecture, and retrain without downtime?', category: 'analytical', split: 'heldout' },
  { id: 'ana-h2', text: 'We need to optimize a supply chain network across 50 warehouses. How do we analyze the data and restructure for minimum cost at maximum throughput?', category: 'analytical', split: 'heldout' },

  // === interpersonal (4 train + 2 held-out) ===
  { id: 'int-t1', text: 'Two senior engineers on our team have a long-standing conflict that is poisoning team morale. How do we resolve this without losing either?', category: 'interpersonal', split: 'train' },
  { id: 'int-t2', text: 'We need to convince stakeholders to adopt a new process they are skeptical about. How do we build trust and negotiate the adoption?', category: 'interpersonal', split: 'train' },
  { id: 'int-t3', text: 'A team has lost trust in leadership after a failed project. How do we rebuild the culture and morale?', category: 'interpersonal', split: 'train' },
  { id: 'int-t4', text: 'Cross-functional teams are fighting over ownership of a new initiative. How do we negotiate the politics and align everyone?', category: 'interpersonal', split: 'train' },
  { id: 'int-h1', text: 'A long-time employee is resistant to a necessary culture shift. How do we convince them to adopt the change without alienating them?', category: 'interpersonal', split: 'heldout' },
  { id: 'int-h2', text: 'Two departments are in a turf war over budget. How do we negotiate a resolution that builds trust instead of resentment?', category: 'interpersonal', split: 'heldout' },

  // === default (4 train + 2 held-out) — problems that don't fit cleanly in one category ===
  { id: 'def-t1', text: 'Our startup has 6 months of runway left. What should we prioritize to survive and what should we cut?', category: 'default', split: 'train' },
  { id: 'def-t2', text: 'We have conflicting feedback from users about the direction of the product. How do we decide which path to take?', category: 'default', split: 'train' },
  { id: 'def-t3', text: 'A competitor just launched a product that does 80% of what we do, for free. How should we respond?', category: 'default', split: 'train' },
  { id: 'def-t4', text: 'Our team has grown from 5 to 25 people in a year and the old ways of working no longer scale. What should change?', category: 'default', split: 'train' },
  { id: 'def-h1', text: 'We have an opportunity to pivot the company in a new direction but it means abandoning 2 years of work. Is it the right call?', category: 'default', split: 'heldout' },
  { id: 'def-h2', text: 'Our open-source project has become critical infrastructure but we have no funding and 2 burnt-out maintainers. What do we do?', category: 'default', split: 'heldout' },
];

export const TRAIN_PROBLEMS = PROBLEMS.filter(p => p.split === 'train');
export const HELDOUT_PROBLEMS = PROBLEMS.filter(p => p.split === 'heldout');

export function getProblems(split?: 'train' | 'heldout'): Problem[] {
  if (!split) return PROBLEMS;
  return PROBLEMS.filter(p => p.split === split);
}
