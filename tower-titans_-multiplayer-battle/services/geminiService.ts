
import { GoogleGenAI } from "@google/genai";

// Fix: Always use const ai = new GoogleGenAI({apiKey: process.env.API_KEY});
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const getGameCommentary = async (
  mode: string, 
  p1Score: number, 
  p2Score: number,
  event: string
) => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `You are an energetic e-sports commentator for "Tower Titans", a 3D block stacking game. 
      Current Game Mode: ${mode}.
      Player 1 Height: ${p1Score}.
      Opponent Height: ${p2Score}.
      Recent Event: ${event}.
      Provide a short (max 15 words) exciting commentary or trash talk for the screen overlay.`,
      config: {
        temperature: 0.9,
      }
    });
    // Fix: Access .text property directly instead of calling a method or using undefined checks
    return response.text || "Keep stacking, titans!";
  } catch (err) {
    console.error("Gemini failed:", err);
    return "The stack grows higher!";
  }
};

export const getAIOpponentDecision = (
  currentHeight: number, 
  targetX: number, 
  difficulty: number = 0.5
) => {
  // Simple logic for AI "perfect" timing: 
  // Lower difficulty = more variation in placement accuracy
  const errorMargin = (1 - difficulty) * 2;
  const decision = Math.abs(targetX) < errorMargin;
  return decision;
};
