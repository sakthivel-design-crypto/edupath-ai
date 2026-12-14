const httpError = require("../middleware/httpError");

function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

async function generateGeminiJson(prompt, messages) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw httpError(503, messages.notConfigured);
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  if (!/^[a-zA-Z0-9._-]{1,80}$/.test(model)) {
    throw new Error("GEMINI_MODEL contains unsupported characters.");
  }

  let response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
  } catch {
    throw httpError(502, messages.unreachable);
  }

  if (!response.ok) {
    throw httpError(502, messages.failed(response.status));
  }

  let responseBody;
  try {
    responseBody = await response.json();
  } catch {
    throw httpError(502, messages.unreadable);
  }

  const outputText = responseBody?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text)
    .filter((part) => typeof part === "string")
    .join("");
  if (!outputText) {
    throw httpError(502, messages.empty);
  }

  let parsed;
  try {
    parsed = JSON.parse(outputText);
  } catch {
    throw httpError(502, messages.invalid);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw httpError(502, messages.invalid);
  }
  return parsed;
}

module.exports = { generateGeminiJson, isGeminiConfigured };
