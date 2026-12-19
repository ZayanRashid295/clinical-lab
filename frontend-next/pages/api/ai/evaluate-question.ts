import { withApiAuth } from "@/lib/server/with-api-auth";
import type { NextApiRequest, NextApiResponse } from "next"
import fs from "fs"
import path from "path"
import { aiService } from "@/lib/fyp/ai-service"
import type { ConversationContext } from "@/lib/fyp/data-models"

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
  const geminiKeyMatch = backendEnv.match(
    /^(?:GOOGLE_API_KEY|GEMINI_API_KEY)\s*=\s*("?)(.*?)\1\s*$/m,
  )
  if (!geminiKeyMatch?.[2]) return

  const key = geminiKeyMatch[2].trim().replace(/^["']+|["']+$/g, "")
  if (key) process.env.GOOGLE_API_KEY = key
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"])
    return res.status(405).json({ error: "Method not allowed" })
  }

  try {
    hydrateGeminiApiKeyFromBackendEnv()
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body
    const { studentQuestion, context }: { studentQuestion: string; context: ConversationContext } = body || {}

    if (!studentQuestion || !context) {
      return res.status(400).json({ error: "studentQuestion and context are required" })
    }

    const evaluation = await aiService.evaluateStudentQuestion(studentQuestion, context)
    return res.status(200).json({
      shouldIntervene: evaluation.shouldIntervene ?? false,
      content: evaluation.content,
      confidence: evaluation.confidence,
      fallback: evaluation.confidence < 0.7,
    })
  } catch (error) {
    console.error("Error evaluating student question:", error)
    const details = error instanceof Error ? error.message : "Unknown error"
    return res.status(200).json({
      shouldIntervene: false,
      content: "Continue with your clinical questioning.",
      confidence: 0.5,
      fallback: true,
      warning: details,
    })
  }
}

export default withApiAuth(handler);
