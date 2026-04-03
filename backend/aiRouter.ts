import { GoogleGenAI } from '@google/genai';
import OpenAI from 'openai';

const cache = new Map<string, string>();

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const getOpenAIClient = () => {
    const key = (import.meta as any).env?.VITE_OPENAI_API_KEY || process.env.OPENAI_API_KEY;
    return key ? new OpenAI({ apiKey: key, dangerouslyAllowBrowser: true }) : null;
};

const getGeminiClient = () => {
    const key = (import.meta as any).env?.VITE_GEMINI_API_KEY || process.env.GEMINI_API_KEY || process.env.API_KEY;
    return key ? new GoogleGenAI({ apiKey: key }) : null;
};

const getGrokClient = () => {
    const key = (import.meta as any).env?.VITE_GROK_API_KEY || process.env.GROK_API_KEY;
    return key ? new OpenAI({ apiKey: key, baseURL: 'https://api.x.ai/v1', dangerouslyAllowBrowser: true }) : null;
};

export const routeAIRequest = async (config: any, maxRetries = 2) => {
    let promptStr = "";
    let isImage = false;
    
    if (typeof config.contents === 'string') {
        promptStr = config.contents;
    } else if (Array.isArray(config.contents)) {
        promptStr = JSON.stringify(config.contents);
        if (promptStr.includes('mimeType')) isImage = true;
    } else {
        promptStr = JSON.stringify(config.contents);
    }

    const cacheKey = promptStr + (config.config?.responseSchema ? "JSON" : "TEXT");
    if (cache.has(cacheKey)) {
        console.log("Router: Returning cached response.");
        return { text: cache.get(cacheKey) };
    }

    // 1. Primary AI (OpenAI)
    const openai = getOpenAIClient();
    if (openai && !isImage) {
        try {
            console.log("Router: Attempting Primary AI (OpenAI)...");
            const messages = typeof config.contents === 'string' ? [{ role: "user", content: config.contents }] : [{ role: "user", content: promptStr }];
            const completion = await openai.chat.completions.create({
                model: "gpt-4o-mini",
                messages: messages as any,
                response_format: config.config?.responseMimeType === "application/json" ? { type: "json_object" } : undefined,
                temperature: config.config?.temperature || 0.7,
            });
            const result = completion.choices[0].message?.content || "";
            if (result) {
                cache.set(cacheKey, result);
                return { text: result };
            }
        } catch (e: any) {
            console.warn("Router: OpenAI failed -", e.message);
        }
    }

    // 2. Secondary AI (Gemini)
    const gemini = getGeminiClient();
    if (gemini) {
        let retries = maxRetries;
        while(retries > 0) {
            try {
                console.log("Router: Attempting Secondary AI (Gemini)...");
                const response = await gemini.models.generateContent(config);
                if (response.text) {
                    cache.set(cacheKey, response.text);
                    return { text: response.text };
                }
                break;
            } catch (error: any) {
                const isQuotaError = error?.message?.includes("429") || error?.message?.toLowerCase().includes("quota");
                if (isQuotaError && retries > 1) {
                    console.warn(`Router: Gemini Quota Exceeded. Retrying...`);
                    await delay(3000);
                    retries--;
                    continue;
                }
                console.warn("Router: Gemini failed -", error.message);
                break;
            }
        }
    }

    // 3. Tertiary AI (Grok via xAI - OpenAI compatible)
    const grok = getGrokClient();
    if (grok && !isImage) {
        try {
            console.log("Router: Attempting Tertiary AI (Grok/xAI)...");
            const messages = typeof config.contents === 'string' ? [{ role: "user", content: config.contents }] : [{ role: "user", content: promptStr }];
            const completion = await grok.chat.completions.create({
                model: "grok-3-mini-fast",
                messages: messages as any,
                response_format: config.config?.responseMimeType === "application/json" ? { type: "json_object" } : undefined,
                temperature: config.config?.temperature || 0.7,
            });
            const result = completion.choices[0].message?.content || "";
            if (result) {
                cache.set(cacheKey, result);
                return { text: result };
            }
        } catch (e: any) {
            console.warn("Router: Grok failed -", e.message);
        }
    }

    // 5. Predefined Fallback Response
    console.warn("Router: All models failed. Returning offline fallback response.");
    let mockResult = "This is a fallback response as all AI providers are currently unavailable.";
    
    if (config.config?.responseMimeType === "application/json") {
       if (promptStr.includes('quiz')) {
           mockResult = JSON.stringify({
               topic: "Default Quiz (Offline fallback)", 
               questions: [
                   { questionText: "What is 2 + 2?", options: ["3", "4", "5", "6"], correctAnswerIndex: 1 },
                   { questionText: "Which is the largest planet?", options: ["Mars", "Venus", "Jupiter", "Saturn"], correctAnswerIndex: 2 },
                   { questionText: "How many continents are there?", options: ["5", "6", "7", "8"], correctAnswerIndex: 2 },
                   { questionText: "Is water a liquid?", options: ["Yes", "No", "Maybe", "Don't know"], correctAnswerIndex: 0 },
               ]
           });
       }
       else if (promptStr.includes('slide')) mockResult = JSON.stringify({slides:[{title:"Offline Mode", points:["AI is unavailable. Please check API keys."]}]});
       else if (promptStr.includes('case study')) mockResult = JSON.stringify({title:"Offline Case Study", introduction:"N/A", problem:"No connection", solution:"Configure API", conclusion:"N/A"});
       else if (promptStr.includes('notes')) mockResult = JSON.stringify({summary:"Offline Notes", keyPoints:["N/A"], definitions:[{term:"Error", meaning:"No connection"}], slides:[{title:"Error", points:["N/A"]}]});
       else if (promptStr.includes('exam')) mockResult = JSON.stringify({title:"Offline Exam", subject:"N/A", instructions:"N/A", duration:"1H", totalMarks:10, sections:[{title:"Section A", instructions:"Answer all", questions:[{questionText:"Failed to load question", marks:1, answer:"A"}]}]});
       else if (promptStr.includes('lesson')) mockResult = JSON.stringify({segments:[{startMin:0, endMin:10, title:"Offline Segment", activity:"N/A", mode:"both", tools:[]}]});
       else if (promptStr.includes('curriculum')) mockResult = JSON.stringify({topics:[{name:"Offline Topic", demandScore:50, growthTrend:"stable", jobRoles:["None"]}], learningPath:["N/A"]});
       else mockResult = "{}";
    }
    
    // We intentionally do not cache the fallback to allow retrying later, 
    // unless caching fallback is desired.
    return { text: mockResult };
};
