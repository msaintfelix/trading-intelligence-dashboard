import { Mistral } from "@mistralai/mistralai";

export const MISTRAL_MODEL = "mistral-small-latest";

const apiKey = process.env.MISTRAL_API_KEY;

export const mistral = new Mistral(apiKey ?? "");

export function mistralConfigured(): boolean {
  return Boolean(apiKey);
}

export function contentToText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((chunk) => (chunk && typeof chunk === "object" ? String((chunk as { text?: unknown }).text ?? "") : ""))
      .join("");
  }
  return String(content ?? "");
}
