import { withApiAuth } from "@/lib/server/with-api-auth";
import type { NextApiRequest, NextApiResponse } from "next"
import { hydrateGeminiApiKeyFromBackendEnv } from "@/lib/api/hydrate-gemini-from-backend-env"
import { handleGenerateSoapNote } from "@/lib/medprep-shadow/shadow-llm-handlers"

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"])
    return res.status(405).json({ error: "Method not allowed" })
  }
  try {
    hydrateGeminiApiKeyFromBackendEnv()
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body
    const out = await handleGenerateSoapNote(body)
    return res.status(200).json(out)
  } catch (e) {
    console.error("generate-soap-note:", e)
    return res.status(500).json({ success: false, error: "Failed to generate SOAP note" })
  }
}

export default withApiAuth(handler);
