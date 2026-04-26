function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    (value.constructor === Object || Object.getPrototypeOf(value) === null)
  );
}

async function readJson(req) {
  if (isPlainObject(req.body)) return req.body;

  const contentType = String(req.headers["content-type"] || "");
  if (!contentType.includes("application/json")) return null;

  let raw = "";
  for await (const chunk of req) raw += chunk;
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Allow", "POST");
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return;
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: "Missing GROQ_API_KEY" }));
    return;
  }

  const body = await readJson(req);
  const message = body?.message;

  if (!message || typeof message !== "string") {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: "O campo message é obrigatório." }));
    return;
  }

  try {
    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          {
            role: "system",
            content:
              "Você é o SolarAI, um especialista em energia solar brasileiro. Seja prestativo e técnico.",
          },
          { role: "user", content: message },
        ],
      }),
    });

    const data = await groqResponse.json().catch(() => null);
    if (!groqResponse.ok) {
      res.statusCode = groqResponse.status;
      res.end(
        JSON.stringify({
          error:
            data?.error?.message ||
            data?.message ||
            "Erro ao chamar a API da Groq.",
        })
      );
      return;
    }

    const content = data?.choices?.[0]?.message?.content;
    res.statusCode = 200;
    res.end(JSON.stringify({ response: content || "Sem resposta da IA." }));
  } catch (error) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: "Erro interno ao processar a mensagem." }));
  }
}

