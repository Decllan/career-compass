// Career Compass · AI Counsellor proxy
// Keeps the Anthropic API key server-side. The browser calls
// /.netlify/functions/counsellor and this forwards to Anthropic.
//
// REQUIRED SETUP (one time, in the Netlify dashboard):
//   Site configuration → Environment variables → Add variable
//   Key:   ANTHROPIC_API_KEY
//   Value: your key from https://console.anthropic.com

exports.handler = async function (event) {
  const headers = {
    "Content-Type": "application/json",
    // Same-origin calls don't need CORS, but this keeps local testing easy:
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers, body: "" };
  }
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "POST only" }) };
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: "ANTHROPIC_API_KEY is not set in Netlify environment variables" }),
    };
  }

  // Basic guards
  const body = event.body || "";
  if (body.length > 300000) {
    return { statusCode: 413, headers, body: JSON.stringify({ error: "Payload too large" }) };
  }
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ error: "Invalid JSON" }) };
  }
  // Only allow the fields the counsellor actually uses; cap output size
  const safe = {
    model: typeof payload.model === "string" ? payload.model : "claude-sonnet-4-6",
    max_tokens: Math.min(Number(payload.max_tokens) || 1000, 1500),
    system: typeof payload.system === "string" ? payload.system : undefined,
    messages: Array.isArray(payload.messages) ? payload.messages : [],
  };

  try {
    const upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(safe),
    });
    const text = await upstream.text();
    return { statusCode: upstream.status, headers, body: text };
  } catch (err) {
    return { statusCode: 502, headers, body: JSON.stringify({ error: "Upstream error", detail: String(err) }) };
  }
};
