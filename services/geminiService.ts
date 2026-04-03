import { Type } from '@google/genai';
import { Quiz, LectureSlide, CaseStudy, SharedContent, GeneratedLecture, FAQ } from '../types';
import { routeAIRequest as generateWithRetry } from '../backend/aiRouter';

const quizSchema = {
    type: Type.OBJECT,
    properties: {
        topic: { type: Type.STRING },
        questions: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    questionText: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctAnswerIndex: { type: Type.INTEGER }
                },
                required: ["questionText", "options", "correctAnswerIndex"]
            }
        }
    },
    required: ["topic", "questions"]
};

const lectureSlidesSchema = {
    type: Type.OBJECT,
    properties: {
        slides: {
            type: Type.ARRAY,
            description: "An array of lecture slides.",
            items: {
                type: Type.OBJECT,
                properties: {
                    title: { type: Type.STRING },
                    points: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["title", "points"]
            }
        }
    },
    required: ["slides"]
};

const caseStudySchema = {
    type: Type.OBJECT,
    properties: {
        title: { type: Type.STRING },
        introduction: { type: Type.STRING },
        problem: { type: Type.STRING },
        solution: { type: Type.STRING },
        conclusion: { type: Type.STRING }
    },
    required: ["title", "introduction", "problem", "solution", "conclusion"]
};

const notesSchema = {
    type: Type.OBJECT,
    properties: {
        summary: { type: Type.STRING },
        keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
        definitions: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: { term: { type: Type.STRING }, meaning: { type: Type.STRING } },
                required: ["term", "meaning"]
            }
        },
        slides: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: { title: { type: Type.STRING }, points: { type: Type.ARRAY, items: { type: Type.STRING } } },
                required: ["title", "points"]
            }
        }
    },
    required: ["summary", "keyPoints", "definitions", "slides"]
};

const examPaperSchema = {
    type: Type.OBJECT,
    properties: {
        title: { type: Type.STRING },
        subject: { type: Type.STRING },
        instructions: { type: Type.STRING },
        duration: { type: Type.STRING },
        totalMarks: { type: Type.INTEGER },
        sections: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    title: { type: Type.STRING },
                    instructions: { type: Type.STRING },
                    questions: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                questionText: { type: Type.STRING },
                                marks: { type: Type.INTEGER },
                                answer: { type: Type.STRING }
                            },
                        }
                    }
                },
            }
        }
    },
    required: ["title", "subject", "instructions", "duration", "totalMarks", "sections"]
};

export const generateQuiz = async (topic: string, numQuestions: number, difficulty: string): Promise<Omit<Quiz, 'id' | 'classCode'>> => {
    if (!topic || !topic.trim()) throw new Error("Error: Insufficient input");
    const prompt = `Generate a quiz about "${topic}" with exactly ${numQuestions} multiple-choice questions. The difficulty level should be ${difficulty}. Each question must have exactly 4 options. Ensure one option is clearly correct.`;
    
    try {
        const response = await generateWithRetry({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: quizSchema,
                temperature: 0.7,
            }
        });
        const text = response.text || "";
        const quizData = JSON.parse(text);
        
        return {
            topic: quizData.topic || topic,
            questions: (quizData.questions || []).map((q: any, idx: number) => ({
                questionText: q.questionText || `Question ${idx + 1}`,
                options: q.options || ["A", "B", "C", "D"],
                correctAnswerIndex: q.correctAnswerIndex ?? 0
            })).slice(0, numQuestions)
        };
    } catch (error: any) { 
        return {
           topic: "Default Quiz (Offline fallback)", 
           questions: [{ questionText: "Fallback question 1", options: ["A", "B", "C", "D"], correctAnswerIndex: 0 }]
        }; 
    }
};

export const generateQuizFromContent = async (content: string, numQuestions: number, difficulty: string): Promise<Omit<Quiz, 'id' | 'classCode'>> => {
    if (!content || !content.trim()) throw new Error("Error: Insufficient input");
    const prompt = `Generate a quiz based on the following content. Create exactly ${numQuestions} multiple-choice questions with a difficulty level of ${difficulty}. Each question must have exactly 4 options. Ensure one option is clearly correct.\n\nContent:\n---\n${content}\n---`;
    
    try {
        const response = await generateWithRetry({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: quizSchema,
                temperature: 0.7,
            }
        });
        const text = response.text || "";
        const quizData = JSON.parse(text);
        return {
            topic: quizData.topic || "Quiz from context",
            questions: (quizData.questions || []).map((q: any, idx: number) => ({
                questionText: q.questionText || `Question ${idx + 1}`,
                options: q.options || ["A", "B", "C", "D"],
                correctAnswerIndex: q.correctAnswerIndex ?? 0
            })).slice(0, numQuestions)
        };
    } catch (error: any) { 
        return {
           topic: "Context Quiz (Offline fallback)", 
           questions: [{ questionText: "Fallback question 1", options: ["A", "B", "C", "D"], correctAnswerIndex: 0 }]
        }; 
    }
};

export const generateLectureSlides = async (outline: string): Promise<{ slides: LectureSlide[] }> => {
    if (!outline || !outline.trim()) throw new Error("Error: Insufficient input");
    const prompt = `Based on the following topic outline, generate a set of lecture slides. Each slide should have a clear title and concise bullet points.\n\nTopic Outline:\n---\n${outline}\n---`;
    
    try {
        const response = await generateWithRetry({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: lectureSlidesSchema,
            }
        });
        return JSON.parse(response.text || "{}");
    } catch (error: any) { return { slides: [{ title: "Offline Mode", points: ["AI is unavailable."] }] }; }
};

export const generateCaseStudy = async (outline: string): Promise<Omit<CaseStudy, 'id' | 'classCode'>> => {
    if (!outline || !outline.trim()) throw new Error("Error: Insufficient input");
    const prompt = `Based on the following topic outline, generate a detailed case study. Include a title, introduction, a central problem, a proposed solution, and a conclusion.\n\nTopic Outline:\n---\n${outline}\n---`;
    
    try {
        const response = await generateWithRetry({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: caseStudySchema,
            }
        });
        return JSON.parse(response.text || "{}");
    } catch (error: any) { return { title: "Offline Case Study", introduction: "N/A", problem: "No connection", solution: "Configure API", conclusion: "N/A" }; }
};

export const summarizeText = async (text: string): Promise<string> => {
    if (!text || !text.trim()) return "Error: Insufficient input";
    const prompt = `Summarize the following content for a student in a few key points:\n\n---\n${text}\n---`;
    try {
        const response = await generateWithRetry({ model: "gemini-2.5-flash", contents: prompt });
        return response.text || "";
    } catch (error: any) { return "Summary unavailable. Please try later."; }
};

export const translateText = async (text: string, language: string): Promise<string> => {
    if (!text || !text.trim()) return "Error: Insufficient input";
    const prompt = `Translate the following text to ${language}:\n\n---\n${text}\n---`;
    try {
        const response = await generateWithRetry({ model: "gemini-2.5-flash", contents: prompt });
        return response.text || "";
    } catch (error: any) { return text; }
};

export const analyzeImageContent = async (base64Image: string, mimeType: string): Promise<string> => {
    if (!base64Image) return "Error: Insufficient input";
    const prompt = "Describe this image and extract any text you see. Present the text first, then the description.";
    
    const partsStr = base64Image.split(',');
    const base64Data = partsStr.length > 1 ? partsStr[1] : base64Image;
    
    try {
        const response = await generateWithRetry({
            model: "gemini-2.5-flash",
            contents: [{role: "user", parts: [{inlineData: {data: base64Data, mimeType}}, {text: prompt}]}]
        });
        return response.text || "";
    } catch (error: any) { return "Image analysis unavailable"; }
};

export const getExplanation = async (question: string): Promise<string> => {
    if (!question || !question.trim()) return "Error: Insufficient input";
    const prompt = `You are a helpful and friendly AI Doubt Solver. Answer the student's query with a very simple explanation. Use simple terms and provide a short, clear example to illustrate your point.\n\nStudent's question: "${question}"`;
    try {
        const response = await generateWithRetry({ model: "gemini-2.5-flash", contents: prompt });
        return response.text || "";
    } catch (error: any) { return "I'm having trouble connecting to AI. Please try again later."; }
};

export const performSmartSearch = async (query: string, knowledgeBase: any): Promise<{ answer: string; sources: { name: string; type: string }[] }> => {
    if (!query || !query.trim()) return { answer: "Error: Insufficient input", sources: [] };
    const { quizzes, lectures, caseStudies, sharedContent, faqs } = knowledgeBase;
    const queryKeywords = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (queryKeywords.length === 0) return { answer: "Please enter a search query.", sources: [] };
    
    const retrievedDocs: { name: string; type: string; content: string }[] = [];
    const pushDoc = (name: string, type: string, content: string) => { if (queryKeywords.some(kw => content.toLowerCase().includes(kw))) retrievedDocs.push({ name, type, content }); };
    
    quizzes.forEach((quiz: any) => pushDoc(quiz.topic, 'Quiz', `Topic: ${quiz.topic}. Questions: ${quiz.questions.map((q: any) => q.questionText).join(' ')}`));
    lectures.forEach((lecture: any) => pushDoc(lecture.topic, 'Lecture', `Topic: ${lecture.topic}. Slides: ${lecture.slides.map((s: any) => `${s.title}: ${s.points.join(' ')}`).join('. ')}`));
    caseStudies.forEach((study: any) => pushDoc(study.title, 'Case Study', `Title: ${study.title}. Content: ${study.introduction} ${study.problem} ${study.solution} ${study.conclusion}`));
    sharedContent.forEach((item: any) => pushDoc(item.title, 'Shared Content', `Title: ${item.title}. Description: ${item.description}. ${item.type === 'text' ? `Content: ${item.content}` : `File: ${item.fileName}`}`));
    faqs.forEach((faq: any) => pushDoc(faq.question, 'FAQ', `Question: ${faq.question}. Answer: ${faq.answer}`));
    
    if (retrievedDocs.length === 0) return { answer: "I could not find any relevant information matching your search.", sources: [] };
    
    const context = retrievedDocs.map(doc => `Source (${doc.type}): ${doc.name}\nContent: ${doc.content}`).join('\n\n---\n\n');
    const prompt = `You are a helpful AI assistant for a classroom platform. Based ONLY on the following context, provide a concise answer to the user's question. Do not use any outside knowledge.\n\nContext:\n---\n${context}\n---\n\nUser Question: "${query}"`;
    try {
        const response = await generateWithRetry({ model: "gemini-2.5-flash", contents: prompt });
        return { answer: response.text || "", sources: retrievedDocs.map(doc => ({ name: doc.name, type: doc.type })) };
    } catch (error: any) { return { answer: "Search temporarily unavailable", sources: [] }; }
};

export const generateNotesFromTranscript = async (transcript: string): Promise<any> => {
    if (!transcript || !transcript.trim()) throw new Error("Error: Insufficient input");
    const prompt = `You are an educational assistant. Convert the following lecture transcript into structured notes. Include headings, bullet points, definitions, and a summary.\n\nTranscript:\n${transcript}`;
    try {
        const response = await generateWithRetry({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: { responseMimeType: "application/json", responseSchema: notesSchema }
        });
        return JSON.parse(response.text || "{}");
    } catch (error: any) { return { summary: "Offline Notes", keyPoints: ["N/A"], definitions: [], slides: [{ title: "Error", points: ["N/A"] }] }; }
};

export const generateExamPaperAI = async (subject: string, topic: string, numSections: number, difficulty: string): Promise<any> => {
    if (!subject.trim() || !topic.trim()) throw new Error("Error: Insufficient input");
    const prompt = `Generate a structured exam paper.\nSubject: ${subject}, Topic: ${topic}, Difficulty: ${difficulty}.\nIMPORTANT RULE: You MUST create exactly ${numSections} sections. Return ONLY valid JSON matching the schema.`;
    try {
        const response = await generateWithRetry({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: { responseMimeType: "application/json", responseSchema: examPaperSchema }
        });
        return JSON.parse(response.text || "{}");
    } catch (error: any) { return { title: "Offline Exam", subject: "N/A", instructions: "N/A", duration: "1H", totalMarks: 10, sections: [{ title: "Section A", instructions: "Answer all", questions: [{ questionText: "Failed to load", marks: 1, answer: "A" }] }] }; }
};

export const generateHybridLessonPlanAI = async (topic: string, onlineCount: number, offlineCount: number): Promise<{ segments: any[] }> => {
    if (!topic || !topic.trim()) throw new Error("Error: Insufficient input");
    const prompt = `Generate a 60-minute hybrid classroom lesson plan as a JSON object for the topic: "${topic}". Online students: ${onlineCount}, Offline students: ${offlineCount}.\nReturn 5-7 segments totalling 60 minutes. Tools could include Zoom, Miro, Mentimeter.`;
    const lessonSchema = {
        type: Type.OBJECT,
        properties: {
            segments: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: {
                        startMin: { type: Type.NUMBER },
                        endMin: { type: Type.NUMBER },
                        title: { type: Type.STRING },
                        activity: { type: Type.STRING },
                        mode: { type: Type.STRING },
                        tools: { type: Type.ARRAY, items: { type: Type.STRING } }
                    },
                    required: ["startMin", "endMin", "title", "activity", "mode", "tools"]
                }
            }
        },
        required: ["segments"]
    };
    try {
        const response = await generateWithRetry({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: { responseMimeType: "application/json", responseSchema: lessonSchema }
        });
        return JSON.parse(response.text || "{}");
    } catch (error) { return { segments: [{ startMin: 0, endMin: 10, title: "Offline Segment", activity: "N/A", mode: "both", tools: [] }] }; }
};

export const generateCurriculumIntelligenceAI = async (domain: string): Promise<{ topics: any[], learningPath: string[] }> => {
    if (!domain || !domain.trim()) throw new Error("Error: Insufficient input");
    const prompt = `Generate market-aligned curriculum intelligence for the technology domain: "${domain}". Include 5-7 trending topics and a 4-6 step learning path.`;
    const intelSchema = {
        type: Type.OBJECT,
        properties: {
            topics: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: {
                        name: { type: Type.STRING },
                        demandScore: { type: Type.NUMBER },
                        growthTrend: { type: Type.STRING },
                        jobRoles: { type: Type.ARRAY, items: { type: Type.STRING } }
                    },
                    required: ["name", "demandScore", "growthTrend", "jobRoles"]
                }
            },
            learningPath: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ["topics", "learningPath"]
    };
    try {
        const response = await generateWithRetry({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: { responseMimeType: "application/json", responseSchema: intelSchema }
        });
        return JSON.parse(response.text || "{}");
    } catch (error) { return { topics: [{ name: "Offline Topic", demandScore: 50, growthTrend: "stable", jobRoles: [] }], learningPath: ["N/A"] }; }
};
