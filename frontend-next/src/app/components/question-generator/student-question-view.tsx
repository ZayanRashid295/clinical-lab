"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { Card } from "@/shared/ui/card"
import { Button } from "@/shared/ui/button"
import { useToast } from "@/shared/ui/use-toast"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog"
import { ChevronRight } from "lucide-react"
import { PRIMARY_BUTTON, TestQuestionView } from "../test-session/TestQuestionView"
import { toTestQuestion, type TestQuestion } from "../test-session/test-question"
import { QuestionsService } from "@/app/services/questions/questions.service"
import { QuestionPapersService } from "@/app/services/assessments/question-papers.service"
import { QuestionPaperQuestionsService } from "@/app/services/assessments/question-paper-questions.service"
import { authService } from "@/shared/services/auth.service"
import { savedAnswerIndex } from "@/app/utils/saved-answer"
import { poolDescription } from "@/app/utils/question-pool"
import { useQuestionTimer } from "@/hooks/useQuestionTimer"
import { hidesAnswers, timeLimitMinutes } from "@/app/utils/test-completion"
import type { QuestionPaperType } from "@/app/types/assessment"
import { ExamCountdown } from "./exam-countdown"
import {
  STUDY_FEATURE_KEYS,
  useStudyFeatureGate,
} from "@/hooks/useSubscriptionUpgradeModal"
import { isSubscriptionUpgradeRequiredError } from "@/app/services/base/api-http-error"
import Link from "next/link"

/** Tests being created right now, by the address that asked for them. */
const testsBeingCreated = new Map<string, Promise<void>>()

export default function StudentQuestionView() {
  const { toast } = useToast()
  const router = useRouter()
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [questions, setQuestions] = useState<TestQuestion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showEndTestDialog, setShowEndTestDialog] = useState(false)
  const [isEndingTest, setIsEndingTest] = useState(false)
  const [testType, setTestType] = useState<QuestionPaperType>("practice")
  const isMockExam = testType === "mock"
  /** No feedback until the test is finished, and answers can be changed. */
  const answersHidden = hidesAnswers(testType)
  const [examEndsAt, setExamEndsAt] = useState<number | null>(null)
  const timeUpHandled = useRef(false)
  const [accessBlocked, setAccessBlocked] = useState(false)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  /** Options chosen but not submitted yet. */
  const [picks, setPicks] = useState<Record<string, number>>({})
  const [testName, setTestName] = useState("")
  const [markedQuestions, setMarkedQuestions] = useState<Set<string>>(new Set())
  const [questionPaperQuestionIds, setQuestionPaperQuestionIds] = useState<Record<string, string>>({})
  const questionsService = new QuestionsService()
  const questionPapersService = new QuestionPapersService()
  const questionPaperQuestionsService = new QuestionPaperQuestionsService()
  const questionTimer = useQuestionTimer(
    questions[currentQuestionIndex]?.id,
    !isEndingTest,
    (questionId, seconds) => {
      const qpqId = questionPaperQuestionIds[questionId]
      if (!qpqId) return false
      questionPaperQuestionsService
        .saveTimeSpent(qpqId, seconds)
        .catch((err) => console.error("Failed to save time spent:", err))
      return true
    }
  )
  const {
    handleSubscriptionError,
    openUpgrade,
    UpgradeModal,
    hasAccess: hasQbankAccess,
  } = useStudyFeatureGate(STUDY_FEATURE_KEYS.createTest, "Practice");

  const blockForMissingQbankAccess = (err?: unknown) => {
    if (err) handleSubscriptionError(err, "Practice")
    else openUpgrade()
    setAccessBlocked(true)
    setError(null)
    setQuestions([])
  }

  // Helper function to get URL search params
  const getSearchParams = () => {
    if (typeof window === "undefined") return new URLSearchParams()
    return new URLSearchParams(window.location.search)
  }

  /** What was chosen on the Create Test page. */
  const getNewTestSettings = (
    questionCount: number
  ): { type: QuestionPaperType; timeLimit?: number; description?: string } => {
    const params = getSearchParams()
    const timed = params.get("timed") === "true"
    return {
      type: params.get("mode") === "exam" ? "exam" : timed ? "timed" : "practice",
      timeLimit: timed ? timeLimitMinutes(questionCount) : undefined,
      description: poolDescription(params.get("pool"), params.get("marked") === "true"),
    }
  }

  useEffect(() => {
    void loadQuestions().catch(() => {})
  }, [])

  const loadQuestions = async () => {
    const isNewTest = () => !getSearchParams().get("questionPaperId")
    const search = window.location.search
    // The layout can rebuild this page while a test is being created: wait for
    // that test, whose id is then in the address, instead of creating a second one.
    if (isNewTest()) await testsBeingCreated.get(search)
    if (!isNewTest()) return loadTest()

    const creating = loadTest()
    testsBeingCreated.set(search, creating)
    try {
      await creating
    } finally {
      testsBeingCreated.delete(search)
    }
  }

  const loadTest = async () => {
    try {
      setLoading(true)
      setError(null)
      setAccessBlocked(false)
      
      // Check if auth token exists
      const token = typeof window !== "undefined" ? localStorage.getItem("authToken") : null
      if (!token) {
        console.warn("⚠️ No auth token found. Questions endpoint requires authentication.")
        setError("Authentication required. Please log in to view questions.")
        setQuestions([])
        setLoading(false)
        return
      }

      // Check for filter parameters in URL
      const searchParams = getSearchParams()
      const questionPaperIdParam = searchParams.get("questionPaperId")
      const tagIdsParam = searchParams.get("tagIds")
      const systemIdsParam = searchParams.get("systemIds")
      const subjectIdsParam = searchParams.get("subjectIds") // Deprecated, but keep for fallback if needed during transition
      const topicIdsParam = searchParams.get("topicIds")
      const subtopicIdsParam = searchParams.get("subtopicIds")
      const poolParam = searchParams.get("pool")
      const markedParam = searchParams.get("marked")
      const limitParam = searchParams.get("limit")

      let allQuestions: any[] = []

      // If questionPaperId is provided, load from saved test
      if (questionPaperIdParam) {
        // Fetch question paper questions
        const questionsRequest = questionsService.getQuestionsOfPaper(questionPaperIdParam)
        // Its error is reported where it is awaited; without this it would also be "unhandled".
        questionsRequest.catch(() => undefined)
        const [paper, questionsResponse] = await Promise.all([
          questionPapersService.getQuestionPaper(questionPaperIdParam),
          questionPaperQuestionsService.getQuestionPaperQuestions({
            questionPaperId: questionPaperIdParam,
            // Tests hold at most 40 questions; the default page is only 10.
            limit: 100,
          }),
        ])

        // A finished test can't be answered any more: show its results instead.
        if (paper?.completedAt) {
          router.replace(`/test-results/${questionPaperIdParam}`)
          return
        }
        if (paper) {
          if (paper.remainingSeconds === 0) {
            // Time ran out while the student was away: score what was saved.
            await questionPapersService.submitAssessment(questionPaperIdParam, { userId: paper.userId, answers: [] })
            toast({ title: "Time is up", description: "This test has ended. Your saved answers were scored." })
            router.replace(`/test-results/${questionPaperIdParam}`)
            return
          }
          setTestType(paper.type)
          setTestName(paper.name)
          setExamEndsAt(paper.remainingSeconds ? Date.now() + paper.remainingSeconds * 1000 : null)
        }
        
        // Handle paginated response
        let questionPaperQuestions = Array.isArray(questionsResponse)
          ? questionsResponse
          : (questionsResponse as any)?.data || []
        
        // If paginated, fetch all pages
        if (!Array.isArray(questionsResponse) && (questionsResponse as any)?.pagination) {
          const pagination = (questionsResponse as any).pagination
          let page = 2
          while (page <= pagination.totalPages) {
            const nextPage = await questionPaperQuestionsService.getQuestionPaperQuestions({
              questionPaperId: questionPaperIdParam,
              page,
              limit: 100,
            })
            const nextPageData = Array.isArray(nextPage) ? nextPage : (nextPage as any)?.data || []
            questionPaperQuestions = [...questionPaperQuestions, ...nextPageData]
            page++
          }
        }
        
        // Sort by order to maintain question sequence
        questionPaperQuestions.sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
        
        // Extract question IDs and restore answers, marked status, and question paper question IDs
        const questionIds = questionPaperQuestions.map((qpq: any) => qpq.questionId)
        const savedAnswers = new Map<string, { answer: string; isCorrect?: boolean | null }>()
        const restoredMarked: Set<string> = new Set()
        const restoredQPQIds: Record<string, string> = {}
        
        questionPaperQuestions.forEach((qpq: any) => {
          questionTimer.restore(qpq.questionId, qpq.timeSpent)
          if (qpq.userAnswer) {
            savedAnswers.set(qpq.questionId, { answer: qpq.userAnswer, isCorrect: qpq.isCorrect })
          }
          // Explicitly check for true (handle boolean, string "true", or 1)
          const isMarked = qpq.markedForReview === true || qpq.markedForReview === "true" || qpq.markedForReview === 1
          if (isMarked) {
            restoredMarked.add(qpq.questionId)
          } else {
            // Explicitly handle false values - question is NOT marked
            const isUnmarked = qpq.markedForReview === false || qpq.markedForReview === "false" || qpq.markedForReview === 0
            if (isUnmarked) {
              // Ensure question is NOT in the marked set (explicitly remove if it was there)
              restoredMarked.delete(qpq.questionId)
            } else if (qpq.markedForReview !== null && qpq.markedForReview !== undefined) {
              // Log unexpected values (neither true nor false)
              console.warn(`⚠️ Unexpected markedForReview value for question ${qpq.questionId}:`, qpq.markedForReview, typeof qpq.markedForReview)
            }
          }
          restoredQPQIds[qpq.questionId] = qpq.id
        })
        
        setMarkedQuestions(restoredMarked)
        setQuestionPaperQuestionIds(restoredQPQIds)
        
        
        // Full questions, asked for together with the list above
        if (questionIds.length > 0) {
          try {
            const byId = new Map((await questionsRequest).map((question) => [question.id, question]))
            allQuestions = questionIds.map((id: string) => {
              const question = byId.get(id)
              if (!question) throw new Error("We couldn’t load one or more questions.")
              return question
            })
          } catch (err) {
            if (isSubscriptionUpgradeRequiredError(err)) {
              blockForMissingQbankAccess(err)
              return
            }
            throw err
          }
        }

        // Restore answers as option letters, however they were saved
        const restoredAnswers: Record<string, string> = {}
        allQuestions.forEach((q: any) => {
          const saved = savedAnswers.get(q.id)
          const index = savedAnswerIndex(saved?.answer, q.choices || [], saved?.isCorrect)
          if (index >= 0) restoredAnswers[q.id] = String.fromCharCode(65 + index)
        })
        setAnswers(restoredAnswers)
      } else {
        setTestType(getNewTestSettings(0).type)
        // Original logic for loading from filters or all questions
        const hasFilters = tagIdsParam || systemIdsParam || topicIdsParam

        if (hasFilters) {
        // Use filtered questions endpoint
        const filters: any = {}
        if (tagIdsParam) {
          filters.tagIds = tagIdsParam.split(",").filter((id) => id.trim())
        }
        if (systemIdsParam) {
          filters.systemIds = systemIdsParam.split(",").filter((id) => id.trim())
        }
        if (topicIdsParam) {
          filters.topicIds = topicIdsParam.split(",").filter((id) => id.trim())
        }
        if (subtopicIdsParam) {
          filters.subtopicIds = subtopicIdsParam.split(",").filter((id) => id.trim())
        }
        if (limitParam) {
          filters.limit = parseInt(limitParam, 10)
        } else {
          filters.limit = 100
        }
        if (poolParam) {
          if (poolParam === "marked") {
            // Legacy support: if pool="marked", treat it as marked=true
            filters.marked = true
          } else {
            // Set pool for other types
            filters.pool = poolParam as "unused" | "incorrect" | "correct" | "omitted"
          }
        }
        if (markedParam === "true") {
          filters.marked = true
        }
        filters.hideAnswers = hidesAnswers(getNewTestSettings(0).type)


        allQuestions = await questionsService.getFilteredQuestions(filters)
      } else {
        // Use regular questions endpoint (load all)
        
        const cacheBuster = Date.now()
        let page = 1
        const limit = 100
        let hasMore = true

        while (hasMore && page <= 10) {

          const response = await questionsService.getQuestions({ 
            status: "ACTIVE",
            page,
            limit,
            sortBy: "createdAt",
            sortOrder: "asc",
            _t: cacheBuster,
          })
          
          const questionsData = Array.isArray(response) 
            ? response 
            : (response as any)?.data || []
          
          allQuestions = [...allQuestions, ...questionsData]
          
          if (Array.isArray(response)) {
            hasMore = questionsData.length === limit
          } else {
            const pagination = (response as any)?.pagination
            if (pagination) {
              hasMore = page < pagination.totalPages
            } else {
              hasMore = questionsData.length === limit
            }
          }
          
          if (questionsData.length === 0) {
            hasMore = false
          }
          
          page++
        }
        
        }
      }
      
      if (allQuestions.length === 0) {
        setError("No questions found matching the selected filters.")
        setQuestions([])
        setLoading(false)
        return
      }
      
      const transformedQuestions = allQuestions.map((q, idx) => {
        try {
          return toTestQuestion(q)
        } catch (transformErr: any) {
          console.error(`❌ Failed to transform question ${idx}:`, transformErr)
          return null
        }
      }).filter((q) => q !== null)
      
      if (transformedQuestions.length === 0) {
        setError("Failed to process questions from database.")
        setQuestions([])
      } else {
        setQuestions(transformedQuestions)
        
        // Check if questionPaperId exists in URL - if so, reload marked status from that paper
        const checkParams = getSearchParams()
        const existingQuestionPaperIdForCheck = checkParams.get("questionPaperId")
        
        if (existingQuestionPaperIdForCheck) {
          // Reload marked status from the existing question paper
          try {
            // Fetch all question paper questions with pagination
            let questionPaperQuestions: any[] = []
            let page = 1
            let hasMore = true
            
            while (hasMore) {
              const qpqResponse = await questionPaperQuestionsService.getQuestionPaperQuestions({
                questionPaperId: existingQuestionPaperIdForCheck,
                page,
              })
              
              const qpqArray = Array.isArray(qpqResponse)
                ? qpqResponse
                : (qpqResponse as any)?.data || []
              
              questionPaperQuestions = [...questionPaperQuestions, ...qpqArray]
              
              // Check if there are more pages
              if (Array.isArray(qpqResponse)) {
                hasMore = false
              } else {
                const pagination = (qpqResponse as any)?.pagination
                hasMore = pagination && page < pagination.totalPages
                page++
              }
              
              if (qpqArray.length === 0) {
                hasMore = false
              }
            }
            
            // Restore marked status and question paper question IDs
            const restoredMarked = new Set<string>()
            const restoredQPQIds: Record<string, string> = {}
            
            questionPaperQuestions.forEach((qpq: any) => {
              const isMarked = qpq.markedForReview === true || qpq.markedForReview === "true" || qpq.markedForReview === 1
              if (isMarked) {
                restoredMarked.add(qpq.questionId)
              }
              restoredQPQIds[qpq.questionId] = qpq.id
            })
            
            setMarkedQuestions(restoredMarked)
            setQuestionPaperQuestionIds(restoredQPQIds)
          } catch (error) {
            console.error("Failed to reload marked status from question paper:", error)
          }
        } else {
          // Check if any questions were marked in previous tests (only when loading from filters, not from existing test)
          // Only check for previously marked questions when creating a new test from filters
          try {
            const user = authService.getCurrentUser()
            if (user && user.id && transformedQuestions.length > 0) {
              
              // Get all question paper questions for this user to find previously marked questions
              const questionIds = transformedQuestions.map(q => q.id)
              
              // Fetch all question papers for the user with pagination
              let allQuestionPapers: any[] = []
              let page = 1
              let hasMore = true
              
              while (hasMore) {
                try {
                  const userQuestionPapers = await questionPapersService.getQuestionPapers({
                    userId: user.id,
                    page,
                  })
                  
                  const questionPaperArray = Array.isArray(userQuestionPapers)
                    ? userQuestionPapers
                    : (userQuestionPapers as any)?.data || []
                  
                  allQuestionPapers = [...allQuestionPapers, ...questionPaperArray]
                  
                  // Check if there are more pages
                  if (Array.isArray(userQuestionPapers)) {
                    hasMore = false
                  } else {
                    const pagination = (userQuestionPapers as any)?.pagination
                    hasMore = pagination && page < pagination.totalPages
                    page++
                  }
                  
                  if (questionPaperArray.length === 0) {
                    hasMore = false
                  }
                } catch (error) {
                  console.error(`Failed to fetch question papers page ${page}:`, error)
                  hasMore = false
                }
              }
              
              const questionPaperIds = allQuestionPapers.map((qp: any) => qp.id)
              
              if (questionPaperIds.length > 0) {
                // Get all question paper questions for these question IDs
                const allMarkedQuestions = new Set<string>()
                
                // Fetch question paper questions in batches with pagination
                for (const questionPaperId of questionPaperIds) {
                  try {
                    let qpqPage = 1
                    let qpqHasMore = true
                    
                    while (qpqHasMore) {
                      const qpqResponse = await questionPaperQuestionsService.getQuestionPaperQuestions({
                        questionPaperId,
                        page: qpqPage,
                      })
                      
                      const qpqArray = Array.isArray(qpqResponse)
                        ? qpqResponse
                        : (qpqResponse as any)?.data || []
                      
                      // Check if any of our current questions were marked in this paper
                      qpqArray.forEach((qpq: any) => {
                        if (questionIds.includes(qpq.questionId)) {
                          const isMarked = qpq.markedForReview === true || qpq.markedForReview === "true" || qpq.markedForReview === 1
                          if (isMarked) {
                            allMarkedQuestions.add(qpq.questionId)
                          }
                        }
                      })
                      
                      // Check if there are more pages
                      if (Array.isArray(qpqResponse)) {
                        qpqHasMore = false
                      } else {
                        const pagination = (qpqResponse as any)?.pagination
                        qpqHasMore = pagination && qpqPage < pagination.totalPages
                        qpqPage++
                      }
                      
                      if (qpqArray.length === 0) {
                        qpqHasMore = false
                      }
                    }
                  } catch (error) {
                    console.error(`Failed to fetch questions for paper ${questionPaperId}:`, error)
                  }
                }
                
                if (allMarkedQuestions.size > 0) {
                  // Merge with existing marked questions
                  setMarkedQuestions((prev) => {
                    const merged = new Set(prev)
                    allMarkedQuestions.forEach(id => merged.add(id))
                    return merged
                  })
                }
              }
            }
          } catch (error) {
            console.error("Failed to check for previously marked questions:", error)
            // Don't block the UI if this fails
          }
        }
        
        // If no questionPaperId exists yet, create one so marked status can be saved
        const params = getSearchParams()
        const existingQuestionPaperId = params.get("questionPaperId")
        if (!existingQuestionPaperId && transformedQuestions.length > 0) {
          try {
            const user = authService.getCurrentUser()
            if (user && user.id) {
              const settings = getNewTestSettings(transformedQuestions.length)
              const questionPaper = await questionPapersService.createQuestionPaper({
                userId: user.id,
                name: `Practice Test - ${new Date().toLocaleDateString()}`,
                ...settings,
                totalQuestions: transformedQuestions.length,
                isActive: true,
              })
              
              const newQuestionPaperId = (questionPaper as any)?.id || questionPaper.id
              if (newQuestionPaperId) {
                // Update URL to include questionPaperId
                const currentUrl = new URL(window.location.href)
                currentUrl.searchParams.set("questionPaperId", newQuestionPaperId)
                window.history.replaceState({}, "", currentUrl.toString())
                if ("name" in questionPaper) setTestName(questionPaper.name)
                if (settings.timeLimit) setExamEndsAt(Date.now() + settings.timeLimit * 60_000)
                
                // Get current marked questions state (including previously marked ones)
                // Use the marked questions that were already found above
                const previouslyMarked = new Set<string>()
                // The marked questions state should already be updated from the check above
                // We'll use a simple approach: check the current markedQuestions state
                // But since state updates are async, we'll check directly from the database
                try {
                  // Fetch all question papers for the user with pagination
                  let allQuestionPapers: any[] = []
                  let page = 1
                  let hasMore = true
                  
                  while (hasMore) {
                    try {
                      const userQuestionPapers = await questionPapersService.getQuestionPapers({
                        userId: user.id,
                        page,
                      })
                      
                      const questionPaperArray = Array.isArray(userQuestionPapers)
                        ? userQuestionPapers
                        : (userQuestionPapers as any)?.data || []
                      
                      allQuestionPapers = [...allQuestionPapers, ...questionPaperArray]
                      
                      // Check if there are more pages
                      if (Array.isArray(userQuestionPapers)) {
                        hasMore = false
                      } else {
                        const pagination = (userQuestionPapers as any)?.pagination
                        hasMore = pagination && page < pagination.totalPages
                        page++
                      }
                      
                      if (questionPaperArray.length === 0) {
                        hasMore = false
                      }
                    } catch (error) {
                      console.error(`Failed to fetch question papers page ${page}:`, error)
                      hasMore = false
                    }
                  }
                  
                  const questionPaperIds = allQuestionPapers
                    .map((qp: any) => qp.id)
                    .filter((id: string) => id !== newQuestionPaperId) // Skip current paper
                  
                  for (const qpId of questionPaperIds) {
                    try {
                      let qpqPage = 1
                      let qpqHasMore = true
                      
                      while (qpqHasMore) {
                        const qpqResponse = await questionPaperQuestionsService.getQuestionPaperQuestions({
                          questionPaperId: qpId,
                          page: qpqPage,
                        })
                        
                        const qpqArray = Array.isArray(qpqResponse)
                          ? qpqResponse
                          : (qpqResponse as any)?.data || []
                        
                        qpqArray.forEach((qpq: any) => {
                          if (transformedQuestions.some(q => q.id === qpq.questionId)) {
                            const isMarked = qpq.markedForReview === true || qpq.markedForReview === "true" || qpq.markedForReview === 1
                            if (isMarked) {
                              previouslyMarked.add(qpq.questionId)
                            }
                          }
                        })
                        
                        // Check if there are more pages
                        if (Array.isArray(qpqResponse)) {
                          qpqHasMore = false
                        } else {
                          const pagination = (qpqResponse as any)?.pagination
                          qpqHasMore = pagination && qpqPage < pagination.totalPages
                          qpqPage++
                        }
                        
                        if (qpqArray.length === 0) {
                          qpqHasMore = false
                        }
                      }
                    } catch (error) {
                      // Continue with other papers
                    }
                  }
                } catch (error) {
                  // If this fails, just continue without preserving marked status
                }
                
                // Create question paper questions, preserving marked status from previous tests
                await Promise.all(
                  transformedQuestions.map(async (question, index) => {
                    try {
                      const wasMarkedInPreviousTest = previouslyMarked.has(question.id)
                      const created = await questionPaperQuestionsService.createQuestionPaperQuestion({
                        questionPaperId: newQuestionPaperId,
                        questionId: question.id,
                        order: index,
                        markedForReview: wasMarkedInPreviousTest, // Preserve marked status from previous tests
                      })
                      const id = (created as any)?.id || (created as any)?.data?.id || created?.id
                      if (id) {
                        setQuestionPaperQuestionIds((prev) => ({
                          ...prev,
                          [question.id]: id,
                        }))
                      }
                      // Update marked questions state if this was marked in previous test
                      if (wasMarkedInPreviousTest) {
                        setMarkedQuestions((prev) => {
                          const updated = new Set(prev)
                          updated.add(question.id)
                          return updated
                        })
                      }
                    } catch (error: any) {
                      // If already exists, fetch it
                      if (error.message?.includes("already exists")) {
                        const existing = await questionPaperQuestionsService.getQuestionPaperQuestions({
                          questionPaperId: newQuestionPaperId,
                          questionId: question.id,
                        })
                        const existingArray = Array.isArray(existing) ? existing : []
                        const existingQPQ = existingArray[0]
                        if (existingQPQ) {
                          setQuestionPaperQuestionIds((prev) => ({
                            ...prev,
                            [question.id]: existingQPQ.id,
                          }))
                          // Check if it was marked
                          const isMarked = existingQPQ.markedForReview === true || (typeof existingQPQ.markedForReview === "string" && existingQPQ.markedForReview === "true") || (typeof existingQPQ.markedForReview === "number" && existingQPQ.markedForReview === 1)
                          if (isMarked) {
                            setMarkedQuestions((prev) => {
                              const updated = new Set(prev)
                              updated.add(question.id)
                              return updated
                            })
                          }
                        }
                      }
                    }
                  })
                )
                
              }
            }
          } catch (error) {
            console.error("Failed to create question paper:", error)
            // Don't block the UI if this fails
          }
        }
      }
    } catch (err: any) {
      if (isSubscriptionUpgradeRequiredError(err)) {
        blockForMissingQbankAccess(err)
        return
      }

      console.error("❌ Failed to load questions:", err)

      let errorMessage = err.message || "Failed to load questions"
      if (err.message?.includes("401") || err.message?.includes("Unauthorized")) {
        errorMessage = "Authentication required. Please log in to view questions."
      } else if (err.message?.includes("403") || err.message?.includes("Forbidden")) {
        errorMessage = "You don't have permission to view questions."
      } else if (err.message?.includes("Network") || err.message?.includes("fetch")) {
        errorMessage = "Network error. Please check your connection."
      }

      setAccessBlocked(false)
      setError(errorMessage)
      setQuestions([])
    } finally {
      setLoading(false)
    }
  }

  const saveAnswer = (question: TestQuestion, option: number) => {
    const letter = String.fromCharCode(65 + option)
    setAnswers((prev) => ({ ...prev, [question.id]: letter }))
    // Save answer to database if question paper exists
    void saveAnswerToDatabase(question.id, letter)
  }

  /**
   * An answer that opens the explanation is submitted with a button. While answers stay
   * hidden it can be changed until the end, so choosing an option already saves it.
   */
  const handlePick = (option: number) => {
    const question = questions[currentQuestionIndex]
    if (answersHidden) saveAnswer(question, option)
    else setPicks((prev) => ({ ...prev, [question.id]: option }))
  }

  const handleToggleMark = async () => {
    const currentQuestion = questions[currentQuestionIndex]
    if (!currentQuestion) return

    const isMarked = markedQuestions.has(currentQuestion.id)
    const newMarked = new Set(markedQuestions)
    
    if (isMarked) {
      newMarked.delete(currentQuestion.id)
    } else {
      newMarked.add(currentQuestion.id)
    }
    
    setMarkedQuestions(newMarked)
    
    // Save marked status to database
    await saveMarkedStatusToDatabase(currentQuestion.id, !isMarked)
  }

  const saveAnswerToDatabase = async (questionId: string, answer: string) => {
    try {
      const params = getSearchParams()
      const questionPaperId = params.get("questionPaperId")
      if (!questionPaperId) return

      const qpqId = questionPaperQuestionIds[questionId]
      if (!qpqId) return

      const question = questions.find((q) => q.id === questionId)
      if (!question) return


      await questionPaperQuestionsService.updateQuestionPaperQuestion(qpqId, {
        userAnswer: answer,
        timeSpent: questionTimer.seconds(questionId),
        markedForReview: markedQuestions.has(questionId),
      })
    } catch (error) {
      console.error("Failed to save answer to database:", error)
    }
  }

  const saveMarkedStatusToDatabase = async (questionId: string, marked: boolean) => {
    try {
      const params = getSearchParams()
      const questionPaperId = params.get("questionPaperId")
      if (!questionPaperId) return

      const qpqId = questionPaperQuestionIds[questionId]
      if (!qpqId) {
        // If question paper question doesn't exist yet, create it
        try {
          const created = await questionPaperQuestionsService.createQuestionPaperQuestion({
            questionPaperId,
            questionId,
            order: currentQuestionIndex,
            markedForReview: marked,
          })
          const id = (created as any)?.id || (created as any)?.data?.id || created?.id
          if (id) {
            setQuestionPaperQuestionIds((prev) => ({
              ...prev,
              [questionId]: id,
            }))
          }
        } catch (error: any) {
          // If it already exists, try to update it
          if (error.message?.includes("already exists")) {
            const existing = await questionPaperQuestionsService.getQuestionPaperQuestions({
              questionPaperId,
              questionId,
            })
            const existingArray = Array.isArray(existing) ? existing : []
            const existingQPQ = existingArray[0]
            if (existingQPQ) {
              await questionPaperQuestionsService.updateQuestionPaperQuestion(existingQPQ.id, {
                markedForReview: marked,
              })
              setQuestionPaperQuestionIds((prev) => ({
                ...prev,
                [questionId]: existingQPQ.id,
              }))
            }
          }
        }
        return
      }

      // Update existing question paper question
      const question = questions.find((q) => q.id === questionId)
      const userAnswer = answers[questionId] || null

      // Explicitly include markedForReview even if false to ensure it's sent to the backend
      const updatePayload: any = {
        markedForReview: marked, // Always include, even if false
      }
      
      // Only include userAnswer if it has a value
      if (userAnswer) {
        updatePayload.userAnswer = userAnswer
      }
      
      const updated = await questionPaperQuestionsService.updateQuestionPaperQuestion(qpqId, updatePayload)
      
      // Check the returned value from the update
      const returnedMarked = (updated as any)?.markedForReview ?? (updated as any)?.data?.markedForReview
      if (returnedMarked !== undefined) {
        const isMarkedInReturned = returnedMarked === true || returnedMarked === "true" || returnedMarked === 1
        
        // Sync local state with returned value
        setMarkedQuestions((prev) => {
          const updated = new Set(prev)
          if (isMarkedInReturned) {
            updated.add(questionId)
          } else {
            updated.delete(questionId)
          }
          return updated
        })
      }
      
      // Also verify by fetching the latest value to ensure consistency
      try {
        // Wait a bit for the database to commit the transaction
        await new Promise(resolve => setTimeout(resolve, 100))
        
        const verify = await questionPaperQuestionsService.getQuestionPaperQuestions({
          questionPaperId,
          questionId,
        })
        const verifyArray = Array.isArray(verify) ? verify : (verify as any)?.data || []
        if (verifyArray.length > 0) {
          const latestMarked = verifyArray[0].markedForReview
          const isMarkedInDb = latestMarked === true || latestMarked === "true" || latestMarked === 1
          
          // Sync local state with database value to ensure consistency
          setMarkedQuestions((prev) => {
            const updated = new Set(prev)
            if (isMarkedInDb) {
              updated.add(questionId)
            } else {
              updated.delete(questionId)
            }
            return updated
          })
        }
      } catch (verifyError) {
        console.warn("Failed to verify marked status:", verifyError)
      }
    } catch (error) {
      console.error("Failed to save marked status to database:", error)
      // On error, revert the local state change to match what's in the database
      try {
        const params = getSearchParams()
        const questionPaperIdForRevert = params.get("questionPaperId")
        if (!questionPaperIdForRevert) return
        
        const current = await questionPaperQuestionsService.getQuestionPaperQuestions({
          questionPaperId: questionPaperIdForRevert,
          questionId,
        })
        const currentArray = Array.isArray(current) ? current : (current as any)?.data || []
        if (currentArray.length > 0) {
          const dbMarked = currentArray[0].markedForReview
          const isMarkedInDb = dbMarked === true || dbMarked === "true" || dbMarked === 1
          setMarkedQuestions((prev) => {
            const updated = new Set(prev)
            if (isMarkedInDb) {
              updated.add(questionId)
            } else {
              updated.delete(questionId)
            }
            return updated
          })
        }
      } catch (revertError) {
        console.error("Failed to revert state on error:", revertError)
      }
    }
  }

  /** Saves the test. `finish` also closes and scores it; otherwise it can be resumed. */
  const handleEndTest = async (finish: boolean, timeUp = false) => {
    setIsEndingTest(true)
    // When the time runs out, a chosen option counts even if it wasn't submitted yet.
    const answersToSave: Record<string, string> = timeUp
      ? {
          ...Object.fromEntries(
            Object.entries(picks).map(([id, option]) => [id, String.fromCharCode(65 + option)])
          ),
          ...answers,
        }
      : answers
    try {
      const user = authService.getCurrentUser()
      if (!user || !user.id) {
        throw new Error("User not authenticated")
      }

      // Get URL params for test metadata
      const params = getSearchParams()
      const existingQuestionPaperId = params.get("questionPaperId")
      const tagIds = params.get("tagIds")?.split(",").filter(Boolean) || []
      const systemIds = params.get("systemIds")?.split(",").filter(Boolean) || []
      const subjectIds = params.get("subjectIds")?.split(",").filter(Boolean) || []
      const topicIds = params.get("topicIds")?.split(",").filter(Boolean) || []

      let questionPaperId: string

      // Check if we're resuming an existing test
      if (existingQuestionPaperId) {
        questionPaperId = existingQuestionPaperId

        // Fetch existing question paper questions to get their IDs
        let existingQuestionPaperQuestions = await questionPaperQuestionsService.getQuestionPaperQuestions({
          questionPaperId: existingQuestionPaperId,
        })

        // Handle pagination if needed
        if (!Array.isArray(existingQuestionPaperQuestions)) {
          existingQuestionPaperQuestions = (existingQuestionPaperQuestions as any)?.data || []
        }

        // Fetch all pages if paginated
        const existingArray = Array.isArray(existingQuestionPaperQuestions) 
          ? existingQuestionPaperQuestions 
          : (existingQuestionPaperQuestions as any)?.data || []
        const pagination = !Array.isArray(existingQuestionPaperQuestions) && (existingQuestionPaperQuestions as any)?.pagination
        if (pagination && pagination.totalPages > 1) {
          let allQuestions = [...existingArray]
          let page = 2
          while (page <= pagination.totalPages) {
            const nextPage = await questionPaperQuestionsService.getQuestionPaperQuestions({
              questionPaperId: existingQuestionPaperId,
              page,
            })
            const nextPageArray = Array.isArray(nextPage) ? nextPage : (nextPage as any)?.data || []
            if (nextPageArray.length === 0) break
            allQuestions = [...allQuestions, ...nextPageArray]
            page++
          }
          existingQuestionPaperQuestions = allQuestions
        }

        // Create a map of questionId -> QuestionPaperQuestion for quick lookup
        const existingQPQArray = Array.isArray(existingQuestionPaperQuestions)
          ? existingQuestionPaperQuestions
          : (existingQuestionPaperQuestions as any)?.data || []

        const existingQPQMap = new Map(
          (existingQPQArray as any[])
            .filter((qpq: any) => qpq && (qpq.questionId || qpq.question?.id))
            .map((qpq: any) => [qpq.questionId || qpq.question?.id, qpq])
        )

        const questionIdsInMap = Array.from(existingQPQMap.keys())
        const questionIdsToProcess = questions.map(q => q.id)
        const missingFromMap = questionIdsToProcess.filter(id => !questionIdsInMap.includes(id))
        if (missingFromMap.length > 0) {
          console.warn(`⚠️ Questions not found in map: ${missingFromMap.join(', ')}`)
        }

        // Update or create question paper questions
        const questionUpdates = await Promise.all(
          questions.map(async (question, index) => {
            const existingQPQ = existingQPQMap.get(question.id)
            
            if (existingQPQ) {
              // Update existing question paper question
              const userAnswer = answersToSave[question.id] || null

              // Explicitly set markedForReview to true or false (not undefined)
              const isMarked = markedQuestions.has(question.id)
              // Get time spent for this question
              const timeSpent = questionTimer.seconds(question.id)
              
              await questionPaperQuestionsService.updateQuestionPaperQuestion(existingQPQ.id, {
                userAnswer: userAnswer || undefined,
                timeSpent: timeSpent,
                order: index,
                markedForReview: isMarked, // Explicitly true or false
              })
              return { id: existingQPQ.id, question, success: true }
            } else {
              // Create new question paper question if it doesn't exist
              // First, double-check if it exists (in case it was added between map creation and now)
              try {
                const doubleCheck = await questionPaperQuestionsService.getQuestionPaperQuestions({
                  questionPaperId,
                  questionId: question.id,
                  limit: 1,
                })
                const doubleCheckArray = Array.isArray(doubleCheck) ? doubleCheck : (doubleCheck as any)?.data || []
                const existingQPQFromCheck = doubleCheckArray.find((qpq: any) => 
                  (qpq.questionId === question.id || qpq.question?.id === question.id) &&
                  qpq.questionPaperId === questionPaperId
                ) || doubleCheckArray[0]
                
                if (existingQPQFromCheck && existingQPQFromCheck.id) {
                  // It actually exists, update it instead
                  const userAnswer = answersToSave[question.id] || null
                  const isMarked = markedQuestions.has(question.id)
                  const timeSpent = questionTimer.seconds(question.id)
                  
                  await questionPaperQuestionsService.updateQuestionPaperQuestion(existingQPQFromCheck.id, {
                    userAnswer: userAnswer || undefined,
                    timeSpent: timeSpent,
                    order: index,
                    markedForReview: isMarked,
                  })
                  return { id: existingQPQFromCheck.id, question, success: true }
                }
              } catch (checkError) {
                // If check fails, proceed with creation attempt
                console.warn(`⚠️ Double-check failed for question ${question.id}, proceeding with create:`, checkError)
              }
              
              try {
                const created = await questionPaperQuestionsService.createQuestionPaperQuestion({
                  questionPaperId,
                  questionId: question.id,
                  order: index,
                })
                const id = (created as any)?.id || (created as any)?.data?.id || created?.id
                
                const userAnswer = answersToSave[question.id] || null

              // Explicitly set markedForReview to true or false (not undefined)
              const isMarked = markedQuestions.has(question.id)
              // Get time spent for this question
              const timeSpent = questionTimer.seconds(question.id)
              
              await questionPaperQuestionsService.updateQuestionPaperQuestion(id, {
                userAnswer: userAnswer || undefined,
                timeSpent: timeSpent,
                markedForReview: isMarked, // Explicitly true or false
              })
                return { id, question, success: true }
              } catch (error: any) {
                // If question already exists, try to fetch it and update it instead
                if (error.message?.includes("already in the question paper") || error.message?.includes("already exists")) {
                  console.warn(`⚠️ Question ${question.id} already exists in paper, fetching existing record`)
                  try {
                    // Try to find existing question paper question
                    const existing = await questionPaperQuestionsService.getQuestionPaperQuestions({
                      questionPaperId,
                      questionId: question.id,
                      limit: 100, // Ensure we get the result even if paginated
                    })
                    const existingArray = Array.isArray(existing) ? existing : (existing as any)?.data || []
                    const existingQPQ = existingArray.find((qpq: any) => 
                      (qpq.questionId === question.id || qpq.question?.id === question.id) &&
                      qpq.questionPaperId === questionPaperId
                    ) || existingArray[0]
                    
                    if (existingQPQ && existingQPQ.id) {
                      // Update the existing question paper question
                      const userAnswer = answersToSave[question.id] || null
                      const isMarked = markedQuestions.has(question.id)
                      const timeSpent = questionTimer.seconds(question.id)
                      
                      await questionPaperQuestionsService.updateQuestionPaperQuestion(existingQPQ.id, {
                        userAnswer: userAnswer || undefined,
                        timeSpent: timeSpent,
                        order: index,
                        markedForReview: isMarked,
                      })
                      return { id: existingQPQ.id, question, success: true }
                    } else {
                      console.error(`❌ Could not find existing question paper question for ${question.id} in fetched results`)
                    }
                  } catch (fetchError: any) {
                    console.error(`❌ Failed to fetch existing question ${question.id}:`, fetchError?.message || fetchError)
                  }
                }
                console.error(`Failed to create question paper question for ${question.id}:`, error)
                return { id: null, question, success: false }
              }
            }
          })
        )
      } else {
        // Create new question paper
        const questionPaper = await questionPapersService.createQuestionPaper({
          userId: user.id,
          name: `Practice Test - ${new Date().toLocaleDateString()}`,
          ...getNewTestSettings(questions.length),
          totalQuestions: questions.length,
          isActive: true,
        })

        questionPaperId = (questionPaper as any).id || questionPaper.id
        if (!questionPaperId) {
          throw new Error("Failed to create question paper: No ID returned")
        }

        // Update URL to include questionPaperId so marked status can be saved
        const currentUrl = new URL(window.location.href)
        currentUrl.searchParams.set("questionPaperId", questionPaperId)
        window.history.replaceState({}, "", currentUrl.toString())

        // Create question paper questions first, then update with answers
        const createdQuestions = await Promise.all(
          questions.map(async (question, index) => {
            try {
                const created = await questionPaperQuestionsService.createQuestionPaperQuestion({
                  questionPaperId,
                  questionId: question.id,
                  order: index,
                  markedForReview: markedQuestions.has(question.id),
                })
                // Extract ID from response - handle different response formats
                const id = (created as any)?.id || (created as any)?.data?.id || created?.id
                // Store the mapping
                if (id) {
                  setQuestionPaperQuestionIds((prev) => ({
                    ...prev,
                    [question.id]: id,
                  }))
                }
                return { id, created, question, index, success: true }
            } catch (error: any) {
              // If question already exists, try to fetch it instead
              if (error.message?.includes("already in the question paper") || error.message?.includes("already exists")) {
                console.warn(`Question ${question.id} already exists in paper, fetching existing record`)
                try {
                  // Try to find existing question paper question
                  const existing = await questionPaperQuestionsService.getQuestionPaperQuestions({
                    questionPaperId,
                    questionId: question.id,
                  })
                  const existingArray = Array.isArray(existing) ? existing : []
                  const existingQPQ = existingArray[0]
                  if (existingQPQ) {
                    return { id: existingQPQ.id, created: existingQPQ, question, index, success: true }
                  }
                } catch (fetchError) {
                  console.error("Failed to fetch existing question:", fetchError)
                }
              }
              // Re-throw if we can't handle it
              throw error
            }
          })
        )

        // Update each question with answers and marked status
        await Promise.all(
          createdQuestions
            .filter((item) => item.success && item.id)
            .map(async ({ id, question }) => {
              const userAnswer = answersToSave[question.id] || null

              // Get time spent for this question
              const timeSpent = questionTimer.seconds(question.id)
              
              await questionPaperQuestionsService.updateQuestionPaperQuestion(id, {
                userAnswer: userAnswer || undefined,
                timeSpent: timeSpent,
                markedForReview: markedQuestions.has(question.id),
              })
            })
        )

        // After creating question paper questions, reload them to restore marked status
        try {
          const reloadedResponse = await questionPaperQuestionsService.getQuestionPaperQuestions({
            questionPaperId,
          })
          const reloadedQuestions = Array.isArray(reloadedResponse)
            ? reloadedResponse
            : (reloadedResponse as any)?.data || []
          
          // Restore marked status from database
          const reloadedMarked = new Set<string>()
          reloadedQuestions.forEach((qpq: any) => {
            const isMarked = qpq.markedForReview === true || qpq.markedForReview === "true" || qpq.markedForReview === 1
            if (isMarked) {
              reloadedMarked.add(qpq.questionId)
            }
          })
          
          setMarkedQuestions(reloadedMarked)
        } catch (reloadError) {
          console.error("Failed to reload question paper questions:", reloadError)
        }
      }

      if (finish) {
        // Every answer is saved above; the server scores the whole test.
        await questionPapersService.submitAssessment(questionPaperId, { userId: user.id, answers: [] })
      }

      // Prompt upgrade when test ends without full qbank access
      if (!hasQbankAccess) {
        openUpgrade()
      } else if (finish && testType !== "practice") {
        router.push(`/test-results/${questionPaperId}`)
      } else if (isMockExam) {
        router.push("/mock-exams")
      } else {
        router.push("/previous-tests")
      }
    } catch (error: any) {
      console.error("Failed to end test:", error)
      toast({
        title: "Error",
        description: "Failed to save test. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsEndingTest(false)
      setShowEndTestDialog(false)
    }
  }

  const handleTimeUp = () => {
    if (timeUpHandled.current || isEndingTest) return
    timeUpHandled.current = true
    toast({ title: "Time is up", description: "Your test is being scored." })
    void handleEndTest(true, true)
  }

  if (accessBlocked) {
    return (
      <div className="h-full flex items-center justify-center p-4 sm:p-6 lg:p-8 bg-background dark:bg-gray-900">
        <Card className="p-8 sm:p-12 text-center w-full max-w-md bg-card/50 dark:bg-gray-800/50 backdrop-blur-sm border-border dark:border-gray-700">
          <p className="text-lg font-semibold text-foreground dark:text-slate-100">
            Question bank access required
          </p>
          <p className="mt-2 text-sm text-muted-foreground dark:text-slate-400">
            Your current plan doesn&apos;t include the question bank. Upgrade to start practicing.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button onClick={() => openUpgrade()}>View plans</Button>
            <Button variant="outline" asChild>
              <Link href="/dashboard">Back to dashboard</Link>
            </Button>
          </div>
        </Card>
        {UpgradeModal}
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4 sm:p-6 lg:p-8">
        <Card className="p-8 sm:p-12 text-center w-full max-w-md bg-card/50 dark:bg-gray-800/50 backdrop-blur-sm border-border dark:border-gray-700">
          <p className="text-foreground/70 dark:text-gray-300">Loading questions from database...</p>
          {error && (
            <p className="text-destructive dark:text-red-400 mt-2 text-sm">{error}</p>
          )}
        </Card>
      </div>
    )
  }

  if (questions.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4 sm:p-6 lg:p-8">
        <Card className="p-8 sm:p-12 text-center w-full max-w-md bg-card/50 dark:bg-gray-800/50 backdrop-blur-sm border-border dark:border-gray-700">
          <p className="text-foreground/70 dark:text-gray-300 mb-4">
            {error ? "Failed to load questions" : "No questions available"}
          </p>
          {error && (
            <div className="mt-4 p-4 bg-destructive/10 dark:bg-red-900/20 border border-destructive/20 dark:border-red-800/30 rounded-lg">
              <p className="text-destructive dark:text-red-400 text-sm">{error}</p>
            </div>
          )}
        </Card>
      </div>
    )
  }

  const currentQuestion = questions[currentQuestionIndex]
  const isAnswered = Boolean(answers[currentQuestion.id])
  const showAnswer = isAnswered && !answersHidden
  /** The clock keeps running, so a timed test can't be put aside. */
  const canSaveForLater = !isMockExam && examEndsAt === null
  const testWord = isMockExam ? "exam" : "test"
  const unansweredCount = questions.filter((q) => !answers[q.id]).length
  const isLastQuestion = currentQuestionIndex === questions.length - 1

  return (
    <div className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col" data-testid="student-question-view">
      <TestQuestionView
        modeLabel={isMockExam ? "Mock exam" : testType === "exam" ? "Exam mode" : testType === "timed" ? "Timed mode" : "Tutor mode"}
        title={testName || "Practice Test"}
        clock={examEndsAt !== null ? <ExamCountdown endsAt={examEndsAt} onTimeUp={handleTimeUp} /> : null}
        headerAction={
          <Button variant="outline" onClick={() => setShowEndTestDialog(true)} data-testid="button-end-test">
            {isMockExam ? "End Exam" : "End Test"}
          </Button>
        }
        questions={questions}
        index={currentQuestionIndex}
        answers={questions.map((q) => (answers[q.id] ? answers[q.id].charCodeAt(0) - 65 : undefined))}
        picked={picks[currentQuestion.id]}
        marked={new Set(questions.flatMap((q, i) => (markedQuestions.has(q.id) ? [i] : [])))}
        showResults={!answersHidden}
        explanationOpen={showAnswer}
        locked={showAnswer}
        lockedMessage={
          !answersHidden
            ? "Choose an answer and press Submit to see the explanation"
            : isAnswered
              ? `Answer saved. You can change it until you finish the ${testWord}.`
              : `Choose an answer. Explanations open when you finish the ${testWord}.`
        }
        onPick={handlePick}
        onSubmitAnswer={answersHidden ? undefined : () => saveAnswer(currentQuestion, picks[currentQuestion.id])}
        onToggleMark={() => void handleToggleMark()}
        onGoTo={setCurrentQuestionIndex}
        nextAction={
          isLastQuestion ? (
            <Button
              onClick={() => setShowEndTestDialog(true)}
              className={PRIMARY_BUTTON}
              data-testid="button-submit-test"
            >
              {isMockExam ? "Submit Exam" : "Submit Test"}
            </Button>
          ) : (
            <Button
              onClick={() => setCurrentQuestionIndex(currentQuestionIndex + 1)}
              className={PRIMARY_BUTTON}
              data-testid="button-next"
            >
              {isAnswered ? "Next question" : "Next"}
              <ChevronRight className="ml-1.5 h-4 w-4" />
            </Button>
          )
        }
      />

      <AlertDialog open={showEndTestDialog} onOpenChange={setShowEndTestDialog}>
        <AlertDialogContent className="bg-card dark:bg-gray-800 border-border dark:border-gray-700">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-orange-600 dark:text-orange-400">
              {isMockExam ? "End Exam" : "End Test"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-foreground dark:text-gray-300">
              {unansweredCount > 0
                ? `${unansweredCount} of ${questions.length} questions ${unansweredCount === 1 ? "has" : "have"} no answer.`
                : "You have answered every question."}
              <span className="text-sm text-muted-foreground dark:text-gray-400 mt-2 block">
                {`Finish the ${testWord} to get your score${answersHidden ? " and the explanations" : ""}. Skipped questions count as wrong, and you can't change your answers afterwards.`}
                {canSaveForLater && " Or save it and resume later from Previous Tests."}
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isEndingTest} className="dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600 dark:hover:text-gray-100">
              Keep working
            </AlertDialogCancel>
            {canSaveForLater && (
              <AlertDialogAction
                onClick={() => void handleEndTest(false)}
                disabled={isEndingTest}
                className="border border-border bg-transparent text-foreground hover:bg-secondary/20 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
                data-testid="button-save-for-later"
              >
                Save for later
              </AlertDialogAction>
            )}
            <AlertDialogAction
              onClick={() => void handleEndTest(true)}
              disabled={isEndingTest}
              data-testid="button-finish-test"
              className="bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700 dark:text-white"
            >
              {isEndingTest ? "Saving..." : isMockExam ? "Finish exam" : "Finish test"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {UpgradeModal}
    </div>
  )
}
