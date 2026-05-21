/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { NextResponse } from 'next/server';
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';

// Ensure the API key is available
const apiKey = process.env.GEMINI_API_KEY;
const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

export const maxDuration = 60; // Set max duration for Vercel/Next.js to avoid timeout

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const isQuotaError = (error: any) => {
  const status = error?.status || error?.statusCode || error?.response?.status;
  const message = String(error?.message || error?.toString?.() || '').toLowerCase();
  return status === 429 || /quota|free_tier|rate limit|too many requests/.test(message);
};

const getRetryAfterSeconds = (error: any) => {
  if (!error) return undefined;
  if (typeof error?.retryDelay === 'string') {
    const match = error.retryDelay.match(/([0-9]+)s/);
    if (match) return Number(match[1]);
  }
  const message = String(error?.message || '').toLowerCase();
  const match = message.match(/retry in ([0-9]+)s/);
  if (match) return Number(match[1]);
  return undefined;
};

const getStatusCode = (error: any) => {
  return error?.status || error?.statusCode || (isQuotaError(error) ? 429 : 500);
};

export async function POST(req: Request) {
  try {
    if (!genAI) {
      return NextResponse.json(
        { error: 'Gemini API key is not configured on the server. Please add GEMINI_API_KEY to your .env.local file.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const { image } = body;

    if (!image) {
      return NextResponse.json(
        { error: 'No image provided.' },
        { status: 400 }
      );
    }

    // Extract base64 data (remove data:image/png;base64, etc.)
    const base64Data = image.split(',')[1];
    const mimeType = image.split(';')[0].split(':')[1];

    if (!base64Data) {
      return NextResponse.json({ error: 'Invalid image format.' }, { status: 400 });
    }

    const prompt = `
You are an expert frontend web developer with an eye for stunning design and rich aesthetics.
I am providing you with a sketch/wireframe of a web interface.

Your task is to transform this sketch into a fully functional, production-ready web page. You must meticulously recreate the EXACT layout, proportions, and spatial relationships shown in the image.

Requirements:
- Structural Accuracy: Analyze the bounding boxes, alignment (left/center/right), flex directions (row/column), and gaps between elements. Use CSS Flexbox or Grid precisely to replicate the structure.
- Content: If the image is a wireframe (e.g., squiggly lines or placeholder boxes), infer what the content should be (e.g., a hero image, a nav bar, a pricing card) and fill it with realistic placeholder text and styling that fits the implied design.
- HTML: Write semantic, clean HTML5. Ensure accessibility and a logical document structure.
- CSS: Write beautiful, modern Vanilla CSS. DO NOT use Tailwind or any other framework. 
  - Use rich aesthetics: glassmorphism, subtle gradients, modern typography (like system fonts or Inter), shadows, and micro-interactions (hover/active states).
  - The design should look extremely premium. Avoid basic solid colors; use carefully crafted palettes.
  - Pay VERY close attention to paddings, margins, font sizes, and border-radiuses to ensure the final result looks exactly like the sketch.
  - Ensure the layout is responsive.
- JS: Write Vanilla JavaScript for any interactivity implied by the sketch (e.g., tabs, modal toggles).
- Avoid using external images unless you use reliable placeholder services (e.g., https://picsum.photos).
`;

    const modelsToTry = ["gemini-3.5-flash", "gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"];
    let result = null;
    let lastError = null;

    for (const modelName of modelsToTry) {
      try {
        console.log(`Attempting code generation using model: ${modelName}`);
        const model = genAI.getGenerativeModel({ 
          model: modelName,
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: {
              type: SchemaType.OBJECT,
              properties: {
                html: {
                  type: SchemaType.STRING,
                  description: "Semantic HTML5 code representing the wireframe elements (like header, main, cards, form elements, buttons)."
                },
                css: {
                  type: SchemaType.STRING,
                  description: "Vanilla CSS code for styling, featuring premium glassmorphism, responsive grids, color schemes, and micro-interactions."
                },
                js: {
                  type: SchemaType.STRING,
                  description: "Vanilla JavaScript code representing any dynamic behaviors shown or implied by the elements."
                }
              },
              required: ["html", "css", "js"]
            }
          }
        });

        let retries = 2;
        let delay = 1500;
        
        while (retries > 0) {
          try {
            result = await model.generateContent([
              prompt,
              {
                inlineData: {
                  data: base64Data,
                  mimeType: mimeType
                }
              }
            ]);
            break; // Success with this model!
          } catch (err: any) {
            lastError = err;
            const retryAfter = getRetryAfterSeconds(err);
            const quotaError = isQuotaError(err);

            console.warn(`[${modelName}] API Error: ${err.message}. Retries left: ${retries - 1}. quotaError=${quotaError}`);

            if (quotaError) {
              console.warn(`[${modelName}] Quota exceeded. Breaking retry loop to attempt other models.`);
              break; // Break retry loop to try the next model
            }

            retries--;
            if (retries > 0) {
              await sleep(retryAfter ? retryAfter * 1000 : delay);
              delay *= 2; // Exponential backoff
            }
          }
        }

        if (result) {
          console.log(`Successfully generated code using model: ${modelName}`);
          break; // Stop trying other models
        }
      } catch (err: any) {
        console.error(`Error initializing or invoking model ${modelName}:`, err);
        lastError = err;
      }
    }

    if (!result) {
      throw lastError || new Error("Failed to generate code with all available Gemini models.");
    }

    const responseText = result!.response.text();
    let parsedData = { html: "", css: "", js: "" };
    
    try {
      // First try standard JSON parse
      parsedData = JSON.parse(responseText);
    } catch (e) {
      // Fallback: extract the JSON block between the first '{' and the last '}'
      const startIndex = responseText.indexOf('{');
      const endIndex = responseText.lastIndexOf('}');
      if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
        const jsonStr = responseText.substring(startIndex, endIndex + 1);
        try {
          parsedData = JSON.parse(jsonStr);
        } catch (e2) {
          // Final fallback, clean any markdown blocks and try once more
          const cleaned = jsonStr.replace(/```json/g, '').replace(/```/g, '').trim();
          try {
            parsedData = JSON.parse(cleaned);
          } catch (e3) {
            console.error("Failed to parse AI response. Raw output was:", responseText);
            throw new Error("The AI returned an invalid response format that could not be parsed.");
          }
        }
      } else {
        console.error("No JSON block found in response. Raw output was:", responseText);
        throw new Error("The AI response did not contain a valid JSON object.");
      }
    }

    return NextResponse.json({ code: parsedData });
  } catch (error: any) {
    console.error("Error generating code:", error);
    return NextResponse.json(
      { error: error.message || 'An error occurred during generation.' },
      { status: getStatusCode(error) }
    );
  }
}
