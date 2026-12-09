import { GoogleGenAI } from '@google/genai';

export async function verifyIncidentWithAI({
    title,
    description,
    category,
    imageBuffer,
    mimeType,
    hazardZone,
    isDuplicate,
    exifInfo,
}) {
    try {
        if (!process.env.GEMINI_API_KEY) {
            throw new Error('GEMINI_API_KEY is missing in server/.env');
        }

        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

        const prompt = `You are a strict disaster-response image verification AI for Assam flood management.
Analyze the attached image and citizen report:
- Title: "${title}"
- Flood Category: "${category}"
- Inside Known Flood Hazard Zone: ${hazardZone ? `${hazardZone.district} (${hazardZone.riskLevel})` : 'No'}
- Duplicate Report Within 300m: ${isDuplicate ? 'Yes' : 'No'}
- EXIF Metadata: ${exifInfo ? JSON.stringify(exifInfo) : 'None'}
- Description: "${description || 'N/A'}"

STRICT REJECTION RULES (set isVerified = false):
1. Reject any diagram, flowchart, architecture chart, screenshot, UI screen, meme, poster, text document, or video game image.
2. Reject indoor rooms, selfies, portraits, dry roads, clear skies, or unrelated objects.
3. Only set isVerified = true if the image clearly shows genuine real-world outdoor floodwater, urban waterlogging, river overflow, submerged roads/houses, or active flood rescue.

Respond ONLY in valid JSON (no markdown fences) with this exact schema:
{
  "isVerified": boolean,
  "confidenceScore": number (0-100),
  "severityLevel": number (1-5),
  "waterDepthEstimate": "e.g., Ankle-deep (~0.5 ft), Knee-deep (~1.5 ft), Waist-deep (~3 ft), or N/A",
  "aiSummary": "2-sentence factual assessment of why the image was verified or rejected",
  "emergencyGuidance": "1-sentence immediate safety or response action"
}`;

        const response = await ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: [
                {
                    inlineData: {
                        mimeType,
                        data: imageBuffer.toString('base64'),
                    },
                },
                prompt,
            ],
            config: {
                responseMimeType: 'application/json',
            },
        });

        const rawText = (response.text || '').replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(rawText);

        return {
            isVerified: Boolean(parsed.isVerified),
            confidenceScore: Math.min(100, Math.max(0, Number(parsed.confidenceScore) || 0)),
            severityLevel: Math.min(5, Math.max(1, Number(parsed.severityLevel) || 2)),
            waterDepthEstimate: parsed.waterDepthEstimate || 'Unknown',
            aiSummary: parsed.aiSummary || 'AI visual verification completed.',
            emergencyGuidance: parsed.emergencyGuidance || 'Follow ASDMA flood safety protocols.',
        };
    } catch (error) {
        console.error('Gemini AI Verification Error:', error.message || error);
        return {
            isVerified: false,
            confidenceScore: 0,
            severityLevel: 1,
            waterDepthEstimate: 'N/A',
            aiSummary: `AI verification unavailable (${error.message || 'API error'}). Held in rejected/review queue.`,
            emergencyGuidance: 'Verify server GEMINI_API_KEY configuration and retry.',
        };
    }
}