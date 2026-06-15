export interface GenerationContext {
  readonly userInput: string;
  readonly userContext: readonly string[];
  readonly authoritativeLoreBlock: string;
  readonly relevantMemories: readonly string[];
  readonly storySummary: string;
}

export function buildGenerationMessage(context: GenerationContext): string {
  let contextBlock = '';

  if (context.userContext.length > 0) {
    contextBlock += `\nUser Notes:\n${context.userContext.join('\n')}`;
  }

  if (context.authoritativeLoreBlock) {
    contextBlock += `\n${context.authoritativeLoreBlock}`;
  }

  if (context.relevantMemories.length > 0) {
    contextBlock += `\nRetrieved Memories from Semantic Tree:\n${context.relevantMemories.join('\n')}`;
  }

  if (context.storySummary) {
    contextBlock += `\nStory Summary (Long-term Memory):\n${context.storySummary}`;
  }

  if (!contextBlock) return context.userInput;

  return `(System: Context Injection:\n${contextBlock}\n)\n\n${context.userInput}`;
}
