import { GoogleGenAI, Type } from "@google/genai";
import { GeminiAnalysis } from "../types";

// Initialize the AI client. process.env.API_KEY is expected to be available in the environment.
const getAIClient = () => {
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

export const analyzeArtwork = async (base64Image: string): Promise<GeminiAnalysis> => {
  try {
    const ai = getAIClient();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: "image/png",
              data: base64Image
            }
          },
          {
            text: `Act as a professional screen printing prepress technician. Analyze this artwork for screen printing separation. 
            Determine the complexity, recommend mesh counts (e.g., 110 for bold, 230 for detail), count distinct dominant spot colors suitable for printing, and provide any technical warnings (like gradients that need halftones, very thin lines, or low contrast areas).`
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
    throw new Error("Empty response from Gemini");

  } catch (error) {
    console.error("Gemini Analysis Failed:", error);
    // Graceful fallback for the UI
    return {
      complexity: "Medium",
      recommendedMesh: "110-156",
      warnings: ["AI Analysis currently unavailable. Please inspect artwork manually for thin lines and gradients."],
      colorCountSuggestion: 4,
      summary: "Standard separation parameters applied. Review spot colors in the configuration panel."
    };
  }
};