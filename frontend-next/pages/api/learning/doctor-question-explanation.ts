import { withApiAuth } from "@/lib/server/with-api-auth";
import type { NextApiRequest, NextApiResponse } from "next"
import { hydrateGeminiApiKeyFromBackendEnv } from "@/lib/api/hydrate-gemini-from-backend-env"
import { handleDoctorQuestionExplanation } from "@/lib/medprep-shadow/shadow-llm-handlers"

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"])
    return res.status(405).json({ error: "Method not allowed" })
  }
  try {
    hydrateGeminiApiKeyFromBackendEnv()
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body
    const out = await handleDoctorQuestionExplanation(body)
    return res.status(200).json(out)
  } catch (e) {
    console.error("doctor-question-explanation:", e)
    return res.status(500).json({ error: "Failed to generate explanation" })
  }
}

export default withApiAuth(handler);
