/**
 * Real-time AI Selfie -> 16-bit Pixel-Art Cartoon Character ("Boneco") generator
 * for Voltinha's 100 km Iberian Lynx Collector Card.
 *
 * Uses Vertex AI Gemini 2.5 Flash Image (global) via Cloud Run's built-in service account.
 * Privacy: images are processed strictly in memory and never stored to disk, Firestore, or logs.
 */

import { GoogleAuth } from 'google-auth-library';

const GCP_PROJECT = process.env.GOOGLE_CLOUD_PROJECT || 'terriola-pt-game';
const VERTEX_LOCATION = 'global';
const VERTEX_IMAGE_MODEL = 'gemini-2.5-flash-image';

let cachedAuth = null;

async function getVertexAccessToken() {
  if (!cachedAuth) {
    cachedAuth = new GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    });
  }
  const client = await cachedAuth.getClient();
  const tokenRes = await client.getAccessToken();
  return typeof tokenRes === 'string' ? tokenRes : tokenRes?.token || '';
}

const AVATAR_PROMPT = [
  'Turn the person in this selfie into a charming 16-bit retro pixel-art cartoon character portrait (head and shoulders, facing forward, warm friendly smile).',
  'Keep their recognizable likeness: hairstyle, hair color, facial hair/beard if any, glasses if any, skin tone, eyebrows, and shirt/clothing style.',
  'Style: classic 16-bit SNES/GBA video game character portrait matching Portuguese retro pixel art — bold chunky dark ink outlines (#16161D), clean flat vibrant color blocks, crisp visible pixel grid, zero photorealism.',
  'Background: clean solid bright Portuguese azulejo sky blue (#2296E6) with no clutter from the original room/street.',
  'Composition: centered 1:1 square portrait with breathing room above the head so it fits cleanly inside a circular medallion badge.',
  'STRICT: NO text, NO borders, NO frames, NO watermarks.',
].join(' ');

export async function generatePixelCartoonAvatar({ imageBase64, mimeType = 'image/jpeg' }) {
  const token = await getVertexAccessToken();
  if (!token) {
    throw new Error('Vertex AI auth unavailable');
  }

  const endpoint = `https://aiplatform.googleapis.com/v1/projects/${GCP_PROJECT}/locations/${VERTEX_LOCATION}/publishers/google/models/${VERTEX_IMAGE_MODEL}:generateContent`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 24000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
                  data: imageBase64,
                },
              },
              { text: AVATAR_PROMPT },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['IMAGE'],
        },
      }),
    });

    if (!res.ok) {
      const errSnippet = await res.text().catch(() => '');
      console.warn(`[aiAvatar] Vertex HTTP ${res.status}:`, errSnippet.slice(0, 220));
      throw new Error(`Vertex AI HTTP ${res.status}`);
    }

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const imgPart = parts.find((p) => p?.inlineData?.data);
    if (!imgPart?.inlineData?.data) {
      throw new Error('No avatar image returned');
    }

    return {
      mimeType: imgPart.inlineData.mimeType || 'image/png',
      dataBase64: imgPart.inlineData.data,
    };
  } finally {
    clearTimeout(timer);
  }
}
