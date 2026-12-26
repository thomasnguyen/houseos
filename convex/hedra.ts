// Hedra: the open model that plans a change to a room. It answers Ask first; model.ts keeps a backup from someone else standing by.
// It only ever proposes. ask.js and core.js decide what fits, and send a refused plan back to it with the reasons.
import { env } from './_generated/server';

const HEDRA = 'https://api.hedra.com/v3';

export const hasHedra = () => !!env.HEDRA_API_KEY;

// GLM-5.3 always thinks before it answers, and that counts as written text: `low` keeps the wait and the price down.
// JSON only, because ask.js reads the plan as data
export const onHedra = () => ({
  url: `${env.HEDRA_BASE_URL || HEDRA}/chat/completions`,
  authorization: `Bearer ${env.HEDRA_API_KEY}`,
  models: { main: 'glm-5.3', backup: 'deepseek-v4.1-flash' },
  settings: {
    temperature: 0.2,
    reasoning_effort: 'low',
    response_format: { type: 'json_object' },
  },
});
