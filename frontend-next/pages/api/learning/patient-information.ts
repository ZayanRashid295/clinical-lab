import { withApiAuth } from "@/lib/server/with-api-auth";
import type { NextApiRequest, NextApiResponse } from "next"
import fs from "fs"
import path from "path"
import { learningService } from "@/lib/fyp/learning-service"
import { parseNextJsonBody } from "@/lib/api/parse-json-body"

function hydrateGeminiApiKeyFromBackendEnv() {
  if (
    process.env.GOOGLE_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.NEXT_PUBLIC_GOOGLE_API_KEY ||
    process.env.NEXT_PUBLIC_GEMINI_API_KEY
  ) {
    return
  }

  const backendEnvPath = path.resolve(process.cwd(), "../backend/.env")
  if (!fs.existsSync(backendEnvPath)) return

  const backendEnv = fs.readFileSync(backendEnvPath, "utf8")
  const geminiKeyMatch = backendEnv.match(/^(?:GOOGLE_API_KEY|GEMINI_API_KEY)\s*=\s*("?)(.*?)\1\s*$/m)
  if (!geminiKeyMatch?.[2]) return

  process.env.GOOGLE_API_KEY = geminiKeyMatch[2]
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"])
    return res.status(405).json({ error: "Method not allowed" })
  }

  try {
    hydrateGeminiApiKeyFromBackendEnv()
    const parsed = parseNextJsonBody(req.body)
    if (!parsed.ok) {
      return res.status(400).json({ error: "INVALID_JSON", message: parsed.error })
    }
    const disease = parsed.data.disease as string
    const specialty = parsed.data.specialty as string
    const patientProfile = parsed.data.patientProfile as any
    const symptoms = Array.isArray(parsed.data.symptoms) ? parsed.data.symptoms : []
    const result = await learningService.generatePatientInformation(
      disease,
      specialty,
      patientProfile,
      symptoms
    )
    return res.status(200).json(result)
  } catch {
    return res.status(500).json({ error: "Failed to generate patient information" })
  }
}

export default withApiAuth(handler);
