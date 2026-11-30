export type AIGuideMode = 'ask' | 'visual_guide' | 'walkthrough' | 'troubleshoot';

export type TooltipPosition = 'top' | 'bottom' | 'left' | 'right' | 'auto';

export interface GuideStep {
  stepNumber: number;
  title: string;
  description: string;
  targetSelector: string; // CSS selector or data-guide attribute
  targetTab?: string;     // Active tab required for this step
  tooltipPosition?: TooltipPosition;
  actionRequired?: 'click' | 'input' | 'observe';
  badge?: string;
  autoActionText?: string;
}

export interface WalkthroughScenario {
  id: string;
  title: string;
  description: string;
  category: string;
  iconName: string;
  estimatedTime?: string;
  steps: GuideStep[];
}

export interface TroubleshootingTopic {
  id: string;
  problemTitle: string;
  description: string;
  symptoms: string[];
  possibleCauses: string[];
  resolutionSteps: GuideStep[];
  textSolution: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: number;
  mode?: AIGuideMode;
  scenarioId?: string;
  steps?: GuideStep[];
  suggestedQuestions?: string[];
  isVoiceInput?: boolean;
}

export interface ActiveGuideState {
  scenarioId: string;
  scenarioTitle: string;
  steps: GuideStep[];
  currentStepIndex: number;
  isPlaying: boolean;
  autoPlayIntervalMs: number;
  mode: AIGuideMode;
}
