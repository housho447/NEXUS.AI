import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '20mb' }));

// Lazy initializer for Gemini AI SDK
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn('GEMINI_API_KEY environment variable is not defined.');
    }
    aiClient = new GoogleGenAI({
      apiKey: apiKey || '',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// 1. Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 2. Enhance Prompt API
app.post('/api/enhance-prompt', async (req, res) => {
  try {
    const { prompt, stylePreset, negativePrompt } = req.body;
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt is required' });
      return;
    }

    const ai = getGeminiClient();
    const systemInstruction = `You are a world-class AI video director and cinematographer.
Your task is to take a user's video prompt and expand it into a highly detailed, breathtaking 10-second cinematic video prompt optimized for AI video generation models like Veo.
Include precise lighting (e.g. volumetric rays, rim lighting, atmospheric fog), camera movement (e.g. 35mm slow dolly pan, smooth orbit), color grading, depth of field, motion physics, and ultra-high details.
Also return recommended negative prompt keywords to prevent common flaws.`;

    const userContent = `Original Prompt: "${prompt}"
${stylePreset ? `Style Preset: "${stylePreset}"` : ''}
${negativePrompt ? `Existing Negative Prompt: "${negativePrompt}"` : ''}

Refine and improve this prompt for a 10-second video.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: userContent,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            enhancedPrompt: {
              type: Type.STRING,
              description: 'The ultra-detailed, cinematic expanded video prompt',
            },
            suggestedNegativePrompt: {
              type: Type.STRING,
              description: 'Recommended negative prompt terms to avoid flaws',
            },
            cinematicStyle: {
              type: Type.STRING,
              description: 'Short summary of visual aesthetic',
            },
          },
          required: ['enhancedPrompt', 'suggestedNegativePrompt', 'cinematicStyle'],
        },
      },
    });

    const jsonStr = response.text || '{}';
    const parsed = JSON.parse(jsonStr);
    res.json(parsed);
  } catch (error: any) {
    console.error('Enhance prompt error:', error);
    res.status(500).json({
      error: 'Failed to enhance prompt',
      details: error?.message || 'Unknown error',
    });
  }
});

// 3. Generate Scene Director Script API
app.post('/api/generate-script', async (req, res) => {
  try {
    const { prompt, negativePrompt, aspectRatio, resolution, stylePreset } = req.body;

    const ai = getGeminiClient();
    const systemInstruction = `You are a film director designing a 10-second scene specification for an AI video renderer.
Provide scene parameters including camera movement, lighting, color palette hex codes, motion description, and scene description.`;

    const userContent = `Video Prompt: "${prompt}"
Aspect Ratio: ${aspectRatio}
Resolution: ${resolution}
${stylePreset ? `Style Preset: ${stylePreset}` : ''}
${negativePrompt ? `Negative Prompt: ${negativePrompt}` : ''}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: userContent,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: 'Short 2-4 word title' },
            cameraMovement: { type: Type.STRING, description: 'Camera motion e.g. Smooth 35mm Dolly Pan' },
            lighting: { type: Type.STRING, description: 'Lighting setup description' },
            colorPalette: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3-5 hex color codes for color palette',
            },
            motionDescription: { type: Type.STRING, description: 'Detailed physics and character/object motion' },
            sceneDescription: { type: Type.STRING, description: 'Background and environment details' },
            audioMood: { type: Type.STRING, description: 'Suggested ambient soundscape atmosphere' },
            keyframeDescription: { type: Type.STRING, description: 'Single sentence visual prompt for initial keyframe' },
          },
          required: [
            'title',
            'cameraMovement',
            'lighting',
            'colorPalette',
            'motionDescription',
            'sceneDescription',
            'audioMood',
            'keyframeDescription',
          ],
        },
      },
    });

    const jsonStr = response.text || '{}';
    const scriptData = JSON.parse(jsonStr);
    res.json(scriptData);
  } catch (error: any) {
    console.error('Generate script error:', error);
    // Return fallback script if API error
    res.json({
      title: 'Cinematic AI Scene',
      cameraMovement: 'Slow 35mm Forward Zoom',
      lighting: 'Volumetric Soft Atmosphere',
      colorPalette: ['#0f172a', '#38bdf8', '#818cf8', '#a855f7'],
      motionDescription: 'Fluid environmental particle dynamics over 10 seconds',
      sceneDescription: req.body.prompt || 'Cinematic high quality AI video scene',
      audioMood: 'Deep Ambient Synth Sub-bass',
      keyframeDescription: req.body.prompt || 'Cinematic photo keyframe',
    });
  }
});

// 4. Generate AI Keyframe Image API
app.post('/api/generate-keyframe', async (req, res) => {
  try {
    const { prompt, aspectRatio } = req.body;
    const ai = getGeminiClient();

    // Map aspect ratio to supported imageConfig aspectRatio
    let imageAspectRatio = '16:9';
    if (aspectRatio === '9:16') imageAspectRatio = '9:16';
    if (aspectRatio === '1:1') imageAspectRatio = '1:1';

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite-image',
      contents: {
        parts: [
          {
            text: `High cinematic quality photorealistic keyframe frame for video generation: ${prompt}. Ultra-detailed 8K, vivid lighting, sharp depth of field, masterpiece.`,
          },
        ],
      },
      config: {
        imageConfig: {
          aspectRatio: imageAspectRatio as any,
        },
      },
    });

    let imageDataUrl = '';
    const parts = response.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
      if (part.inlineData) {
        imageDataUrl = `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
        break;
      }
    }

    if (imageDataUrl) {
      res.json({ imageDataUrl });
    } else {
      res.json({ imageDataUrl: null });
    }
  } catch (error: any) {
    console.error('Generate keyframe image error:', error?.message || error);
    res.json({ imageDataUrl: null });
  }
});

// 5. Veo Video Generation API (Server-side Veo operation)
app.post('/api/generate-veo', async (req, res) => {
  try {
    const { prompt, resolution, aspectRatio } = req.body;
    const ai = getGeminiClient();

    // Veo supports 720p or 1080p and 16:9 or 9:16
    let veoResolution = '1080p';
    if (resolution === '720p') veoResolution = '720p';

    let veoAspectRatio = '16:9';
    if (aspectRatio === '9:16') veoAspectRatio = '9:16';

    const operation = await ai.models.generateVideos({
      model: 'veo-3.1-lite-generate-preview',
      prompt: prompt,
      config: {
        numberOfVideos: 1,
        resolution: veoResolution as any,
        aspectRatio: veoAspectRatio as any,
      },
    });

    res.json({ operationName: operation.name });
  } catch (error: any) {
    console.error('Veo video generation error:', error?.message || error);
    res.status(500).json({ error: error?.message || 'Veo generation unavailable' });
  }
});

// Start express server & Vite middleware
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
