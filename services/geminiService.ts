import { GoogleGenAI, Type } from "@google/genai";
import { GeminiAnalysis } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const analyzeArtwork = async (base64Image: string): Promise<GeminiAnalysis> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: "image/png",
              data: base64Image
            }
          },
          {
            text: `Act as a professional screen printing technician. Analyze this artwork for screen printing separation. 
            Determine the complexity, recommend mesh counts, count distinct dominant spot colors suitable for printing, and provide any warnings (like gradients, thin lines, or low contrast).`
          }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            complexity: { type: Type.STRING, enum: ["Low", "Medium", "High"] },
            recommendedMesh: { type: Type.STRING },
            warnings: { type: Type.ARRAY, items: { type: Type.STRING } },
            colorCountSuggestion: { type: Type.NUMBER },
            summary: { type: Type.STRING }
          },
          required: ["complexity", "recommendedMesh", "warnings", "colorCountSuggestion", "summary"]
        }
      }
    });

    if (response.text) {
        return JSON.parse(response.text) as GeminiAnalysis;
    }
    throw new Error("No response text");

  } catch (error) {
    console.error("Gemini Analysis Failed:", error);
    // Fallback if API fails or key missing
    return {
      complexity: "Medium",
      recommendedMesh: "110-156",
      warnings: ["AI Analysis unavailable. Check manual inspection."],
      colorCountSuggestion: 4,
      summary: "Could not retrieve AI analysis. Proceeding with default settings."
    };
  }
};
