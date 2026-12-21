/**
 * The only jobs this server will do. The prompts and answer formats are the app's own
 * files, so the app and the server can't drift apart — and the server can't be used as
 * a general-purpose chatbot on the shared key.
 */
import { LABEL_PROMPT, LABEL_SCHEMA } from '../../app/src/lib/ai/label-schema';
import { MEAL_SCHEMA, SYSTEM_PROMPT, buildUserText } from '../../app/src/lib/ai/schema';

export interface Task {
  system: string;
  schema: object;
  needsImage: boolean;
  userText: (note?: string) => string;
}

export const TASKS: Record<string, Task> = {
  meal_analysis: {
    system: SYSTEM_PROMPT,
    schema: MEAL_SCHEMA,
    needsImage: false, // a typed description alone is fine
    userText: buildUserText,
  },
  nutrition_label: {
    system: LABEL_PROMPT,
    schema: LABEL_SCHEMA,
    needsImage: true,
    userText: () => 'Read this nutrition label.',
  },
};
