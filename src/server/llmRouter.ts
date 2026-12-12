import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { LlmProviderId, LlmProviderStatus } from '../types/trading.ts';
import type { Env } from '../worker/env';

type LlmEnvironment = Pick<
  Env,
  | 'DEFAULT_LLM_PROVIDER'
  | 'GEMINI_MODEL'
  | 'GEMINI_API_KEY'
  | 'DEEPSEEK_BASE_URL'
  | 'DEEPSEEK_MODEL'
  | 'DEEPSEEK_API_KEY'
  | 'OPENAI_BASE_URL'
  | 'OPENAI_MODEL'
  | 'OPENAI_API_KEY'
  | 'SELF_HOSTED_LLM_URL'
  | 'SELF_HOSTED_LLM_MODEL'
  | 'SELF_HOSTED_LLM_API_KEY'
>;

function normalizeBaseUrl(url: string, fallback: string): string {
  const trimmed = (url || fallback).trim().replace(/\/+$/, '');
  return trimmed;
}

export function getDefaultLlmProvider(env: LlmEnvironment): LlmProviderId {
  const raw = (env.DEFAULT_LLM_PROVIDER || 'gemini').toLowerCase().trim();
  if (raw === 'deepseek' || raw === 'openai' || raw === 'selfhost' || raw === 'gemini') {
    return raw;
  }
  return 'gemini';
}

export function getLlmProviderStatuses(env: LlmEnvironment): LlmProviderStatus[] {
  const geminiModel = env.GEMINI_MODEL || 'gemini-4-hydrogen';
  const deepseekModel = env.DEEPSEEK_MODEL || 'deepseek-reasoner';
  const openaiModel = env.OPENAI_MODEL || 'gpt-4o';
  const selfHostModel = env.SELF_HOSTED_LLM_MODEL || 'qwen2.5:32b';
  const selfHostUrl = (env.SELF_HOSTED_LLM_URL || '').trim();
  const selfHostKeySet = Boolean((env.SELF_HOSTED_LLM_API_KEY || '').trim());

  let selfHostEndpointHint = 'Set SELF_HOSTED_LLM_URL in .env';
  if (selfHostUrl) {
    try {
      const parsed = new URL(selfHostUrl);
      selfHostEndpointHint = `${parsed.protocol}//${parsed.host}`;
    } catch {
      selfHostEndpointHint = 'Invalid URL in SELF_HOSTED_LLM_URL';
    }
  }

  return [
    {
      id: 'gemini',
      label: 'Gemini 4',
      model: geminiModel,
      configured: Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      envKeyHint: 'GEMINI_API_KEY',
    },
    {
      id: 'deepseek',
      label: 'DeepSeek',
      model: deepseekModel,
      configured: Boolean((env.DEEPSEEK_API_KEY || '').trim()),
      envKeyHint: 'DEEPSEEK_API_KEY',
    },
    {
      id: 'openai',
      label: 'OpenAI GPT',
      model: openaiModel,
      configured: Boolean((env.OPENAI_API_KEY || '').trim()),
      envKeyHint: 'OPENAI_API_KEY',
    },
    {
      id: 'selfhost',
      label: 'Self-Host LLM',
      model: selfHostModel,
      configured: Boolean(selfHostUrl && selfHostKeySet),
      envKeyHint: 'SELF_HOSTED_LLM_URL',
      endpointHint: selfHostEndpointHint,
    },
  ];
}

function extractJsonObject(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  return candidate;
}

const GEMINI_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    direction: { type: Type.STRING, enum: ['BUY', 'SELL', 'NO_TRADE'] },
    primaryStrategy: { type: Type.STRING, enum: ['ICT', 'BBMA', 'ICT+BBMA', 'NONE'] },
    confidence: { type: Type.INTEGER },
    highConviction: { type: Type.BOOLEAN },
    convictionLabel: { type: Type.STRING },
    session: { type: Type.STRING, enum: ['Asian', 'London', 'New York', 'London/NY Overlap'] },
    entry: { type: Type.NUMBER },
    stopLoss: { type: Type.NUMBER },
    takeProfit1: { type: Type.NUMBER },
    takeProfit2: { type: Type.NUMBER },
    invalidation: { type: Type.NUMBER },
    riskReward: { type: Type.NUMBER },
    ictAnalysis: {
      type: Type.OBJECT,
      properties: {
        liquidityDraw: { type: Type.STRING },
        sweepDetected: { type: Type.STRING },
        displacement: { type: Type.STRING },
        mssOrBos: { type: Type.STRING },
        activeArray: { type: Type.STRING },
        oteZone: { type: Type.STRING },
        inducementStatus: { type: Type.STRING },
        premiumDiscount: { type: Type.STRING },
      },
      required: [
        'liquidityDraw',
        'sweepDetected',
        'displacement',
        'mssOrBos',
        'activeArray',
        'oteZone',
        'inducementStatus',
        'premiumDiscount',
      ],
    },
    bbmaAnalysis: {
      type: Type.OBJECT,
      properties: {
        currentStage: { type: Type.STRING },
        sequenceProgress: { type: Type.STRING },
        ma5Ma10Alignment: { type: Type.STRING },
        midBbPosition: { type: Type.STRING },
        momentumState: { type: Type.STRING },
      },
      required: ['currentStage', 'sequenceProgress', 'ma5Ma10Alignment', 'midBbPosition', 'momentumState'],
    },
    orderFlow: {
      type: Type.OBJECT,
      properties: {
        bias: { type: Type.STRING },
        absorptionSignal: { type: Type.STRING },
        keyLevels: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['bias', 'absorptionSignal', 'keyLevels'],
    },
    debateTranscript: {
      type: Type.OBJECT,
      properties: {
        bullThesis: { type: Type.STRING },
        bearCounter: { type: Type.STRING },
        riskOfficerVerdict: { type: Type.STRING },
      },
      required: ['bullThesis', 'bearCounter', 'riskOfficerVerdict'],
    },
    timeframeBreakdown: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          timeframe: { type: Type.STRING },
          role: { type: Type.STRING, enum: ['HTF Bias', 'MTF Structure', 'LTF Trigger'] },
          bias: { type: Type.STRING, enum: ['Bullish', 'Bearish', 'Neutral'] },
          ictState: { type: Type.STRING },
          bbmaStage: { type: Type.STRING },
          summary: { type: Type.STRING },
        },
        required: ['timeframe', 'role', 'bias', 'ictState', 'bbmaStage', 'summary'],
      },
    },
    contradictions: { type: Type.ARRAY, items: { type: Type.STRING } },
    cautionTags: { type: Type.ARRAY, items: { type: Type.STRING } },
    alternativeScenario: { type: Type.STRING },
    invalidationReason: { type: Type.STRING },
    executiveThesis: { type: Type.STRING },
    selfLearningApplied: { type: Type.STRING },
  },
  required: [
    'direction',
    'primaryStrategy',
    'confidence',
    'highConviction',
    'convictionLabel',
    'session',
    'entry',
    'stopLoss',
    'takeProfit1',
    'takeProfit2',
    'invalidation',
    'riskReward',
    'ictAnalysis',
    'bbmaAnalysis',
    'orderFlow',
    'debateTranscript',
    'timeframeBreakdown',
    'contradictions',
    'cautionTags',
    'alternativeScenario',
    'invalidationReason',
    'executiveThesis',
    'selfLearningApplied',
  ],
};

const OPENAI_JSON_CONTRACT = `
Return ONLY a valid JSON object matching these exact keys (no markdown fences, no commentary outside JSON):
{
  "direction": "BUY" | "SELL" | "NO_TRADE",
  "primaryStrategy": "ICT" | "BBMA" | "ICT+BBMA" | "NONE",
  "confidence": number (0-100 integer),
  "highConviction": boolean,
  "convictionLabel": string,
  "session": "Asian" | "London" | "New York" | "London/NY Overlap",
  "entry": number,
  "stopLoss": number,
  "takeProfit1": number,
  "takeProfit2": number,
  "invalidation": number,
  "riskReward": number,
  "ictAnalysis": {
    "liquidityDraw": string,
    "sweepDetected": string,
    "displacement": string,
    "mssOrBos": string,
    "activeArray": string,
    "oteZone": string,
    "inducementStatus": string,
    "premiumDiscount": string
  },
  "bbmaAnalysis": {
    "currentStage": string,
    "sequenceProgress": string,
    "ma5Ma10Alignment": string,
    "midBbPosition": string,
    "momentumState": string
  },
  "orderFlow": {
    "bias": string,
    "absorptionSignal": string,
    "keyLevels": string[]
  },
  "debateTranscript": {
    "bullThesis": string,
    "bearCounter": string,
    "riskOfficerVerdict": string
  },
  "timeframeBreakdown": [
    {
      "timeframe": string,
      "role": "HTF Bias" | "MTF Structure" | "LTF Trigger",
      "bias": "Bullish" | "Bearish" | "Neutral",
      "ictState": string,
      "bbmaStage": string,
      "summary": string
    }
  ],
  "contradictions": string[],
  "cautionTags": string[],
  "alternativeScenario": string,
  "invalidationReason": string,
  "executiveThesis": string,
  "selfLearningApplied": string
}`;

async function callOpenAiCompatible(params: {
  endpointUrl: string;
  apiKey?: string;
  model: string;
  systemInstruction: string;
  prompt: string;
  enforceJsonFormat: boolean;
  providerLabel: string;
}): Promise<{ rawJson: string; model: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.apiKey) {
    headers.Authorization = `Bearer ${params.apiKey}`;
  }

  const body: Record<string, unknown> = {
    model: params.model,
    messages: [
      {
        role: 'system',
        content: `${params.systemInstruction}\n\n${OPENAI_JSON_CONTRACT}`,
      },
      {
        role: 'user',
        content: params.prompt,
      },
    ],
  };

  if (params.enforceJsonFormat) {
    body.response_format = { type: 'json_object' };
  }

  const resp = await fetch(`${params.endpointUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`${params.providerLabel} API error (${resp.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await resp.json()) as {
    model?: string;
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content || !content.trim()) {
    throw new Error(`${params.providerLabel} returned an empty response.`);
  }

  return {
    rawJson: extractJsonObject(content),
    model: data.model || params.model,
  };
}

export async function runStructuredLlmAnalysis(params: {
  provider?: LlmProviderId;
  systemInstruction: string;
  prompt: string;
  env: LlmEnvironment;
}): Promise<{ rawJson: string; provider: LlmProviderId; model: string }> {
  const provider: LlmProviderId = params.provider || getDefaultLlmProvider(params.env);
  const env = params.env;

  if (provider === 'gemini') {
    const apiKey = env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      throw new Error('GEMINI_API_KEY is not configured in .env / server secrets.');
    }
    const model = env.GEMINI_MODEL || 'gemini-4-hydrogen';
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const response = await ai.models.generateContent({
      model,
      contents: params.prompt,
      config: {
        systemInstruction: params.systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        responseMimeType: 'application/json',
        responseSchema: GEMINI_RESPONSE_SCHEMA,
      },
    });
    const rawText = (response.text || '').trim();
    if (!rawText) {
      throw new Error('Gemini returned an empty analysis payload.');
    }
    return { rawJson: rawText, provider: 'gemini', model };
  }

  if (provider === 'deepseek') {
    const apiKey = (env.DEEPSEEK_API_KEY || '').trim();
    if (!apiKey) {
      throw new Error('DEEPSEEK_API_KEY is not configured in .env. Set DEEPSEEK_API_KEY to use DeepSeek.');
    }
    const baseUrl = normalizeBaseUrl(env.DEEPSEEK_BASE_URL || '', 'https://api.deepseek.com/v1');
    const model = env.DEEPSEEK_MODEL || 'deepseek-reasoner';
    const res = await callOpenAiCompatible({
      endpointUrl: baseUrl,
      apiKey,
      model,
      systemInstruction: params.systemInstruction,
      prompt: params.prompt,
      enforceJsonFormat: model !== 'deepseek-reasoner',
      providerLabel: 'DeepSeek',
    });
    return { ...res, provider: 'deepseek' };
  }

  if (provider === 'openai') {
    const apiKey = (env.OPENAI_API_KEY || '').trim();
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is not configured in .env. Set OPENAI_API_KEY to use GPT.');
    }
    const baseUrl = normalizeBaseUrl(env.OPENAI_BASE_URL || '', 'https://api.openai.com/v1');
    const model = env.OPENAI_MODEL || 'gpt-4o';
    const res = await callOpenAiCompatible({
      endpointUrl: baseUrl,
      apiKey,
      model,
      systemInstruction: params.systemInstruction,
      prompt: params.prompt,
      enforceJsonFormat: true,
      providerLabel: 'OpenAI GPT',
    });
    return { ...res, provider: 'openai' };
  }

  if (provider === 'selfhost') {
    const rawUrl = (env.SELF_HOSTED_LLM_URL || '').trim();
    if (!rawUrl) {
      throw new Error(
        'SELF_HOSTED_LLM_URL is not configured in .env. Point it to your Ollama/vLLM OpenAI-compatible /v1 endpoint.'
      );
    }
    const baseUrl = normalizeBaseUrl(rawUrl, '');
    const model = env.SELF_HOSTED_LLM_MODEL || 'qwen2.5:32b';
    const apiKey = (env.SELF_HOSTED_LLM_API_KEY || '').trim() || undefined;
    const res = await callOpenAiCompatible({
      endpointUrl: baseUrl,
      apiKey,
      model,
      systemInstruction: params.systemInstruction,
      prompt: params.prompt,
      enforceJsonFormat: false,
      providerLabel: 'Self-Hosted LLM',
    });
    return { ...res, provider: 'selfhost' };
  }

  throw new Error(`Unsupported LLM provider: ${String(provider)}`);
}
