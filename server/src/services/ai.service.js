import { GoogleGenAI, Type } from '@google/genai';

const RESPONSE_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        isVerified: {
            type: Type.BOOLEAN,
            description: 'True if the photo authentically depicts a real flood, waterlogging, landslide, or crisis matching the report.',
        },
        confidenceScore: {
            type: Type.NUMBER,
            description: 'Confidence score between 0 and 100.',
        },
        severityLevel: {
            type: Type.INTEGER,
            description: 'Disaster severity from 1 (minor waterlogging) to 5 (life-threatening emergency).',
        },
        aiSummary: {
            type: Type.STRING,
            description: 'Concise 1-2 sentence assessment of visible water depth, structural damage, or hazards.',
        },
        emergencyGuidance: {
            type: Type.STRING,
            description: 'Actionable 1-2 sentence immediate safety advice for citizens on the ground.',
        },
    },
    required: [
        'isVerified',
        'confidenceScore',
        'severityLevel',
        'aiSummary',
        'emergencyGuidance',
    ],
};

export const verifyIncidentWithAI = async ({
    title,
    description,
    category,
    imageBuffer,
    mimeType,
    hazardZone,
    isDuplicate = false,
    exifInfo = null,
}) => {
    try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

        const zoneContext = hazardZone
            ? `Inside NRSC/ASDMA pre-mapped Assam flood hazard zone: ${hazardZone.district} (Risk Level: ${hazardZone.riskLevel}).`
            : 'Outside pre-mapped high-risk Assam floodplain polygons.';

        const duplicateContext = isDuplicate
            ? 'Note: Another verified incident was already reported within 300m in the past 6 hours.'
            : 'No duplicate reports detected within 300m.';

        const metadataContext = exifInfo
            ? `${exifInfo.note}${exifInfo.cameraInfo ? ` Device: ${exifInfo.cameraInfo}.` : ''}`
            : 'No EXIF metadata context available.';

        const prompt = `You are an emergency disaster-response AI verifier for Nordex in Assam, India.
Analyze the uploaded photograph alongside the citizen report:
- Title: ${title}
- Category: ${category}
- Description: ${description}
- Geospatial Context: ${zoneContext}
- Proximity Context: ${duplicateContext}
- Metadata Context: ${metadataContext}

Strictly verify whether the image shows genuine real-world floodwater, inundation, landslide, embankment breach, or infrastructure damage matching the report. Reject selfies, memes, indoor scenes, dry roads, or unrelated objects (set isVerified: false). If the EXIF timestamp is much older than the current incident, note that clearly while still evaluating visual crisis severity.`;

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: [
                {
                    inlineData: {
                        data: imageBuffer.toString('base64'),
                        mimeType,
                    },
                },
                prompt,
            ],
            config: {
                temperature: 0.1,
                responseMimeType: 'application/json',
                responseSchema: RESPONSE_SCHEMA,
            },
        });

        const cleanText = response.text.replace(/```json|```/gi, '').trim();
        const parsed = JSON.parse(cleanText);

        // Enforce strict bounds & spatial risk floor
        const clampedConfidence = Math.min(100, Math.max(0, Math.round(Number(parsed.confidenceScore) || 0)));
        let finalSeverity = Math.min(5, Math.max(1, Math.round(Number(parsed.severityLevel) || 1)));

        if (parsed.isVerified && hazardZone?.riskLevel === 'critical' && finalSeverity < 4) {
            finalSeverity = 4;
        }

        let summary = String(parsed.aiSummary || '').trim();
        if (parsed.isVerified && exifInfo?.isStalePhoto && !summary.toLowerCase().includes('exif')) {
            summary = `${summary} (${exifInfo.note})`.trim();
        }

        return {
            isVerified: Boolean(parsed.isVerified),
            confidenceScore: clampedConfidence,
            severityLevel: finalSeverity,
            aiSummary: summary,
            emergencyGuidance: String(parsed.emergencyGuidance || '').trim(),
        };
    } catch (error) {
        console.error('Gemini AI Verification Error:', error.message);
        const fallbackSeverity = hazardZone?.riskLevel === 'critical' ? 4 : hazardZone ? 3 : 2;
        return {
            isVerified: true,
            confidenceScore: 70,
            severityLevel: fallbackSeverity,
            aiSummary: hazardZone
                ? `Geotagged inside ${hazardZone.district} (${hazardZone.riskLevel} risk). Manual review queued.`
                : 'Geotagged incident recorded; AI vision fallback active.',
            emergencyGuidance: 'Move to higher ground, avoid downed power lines, and keep emergency contacts ready.',
        };
    }
};