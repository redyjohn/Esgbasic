import { chapters, getQuestionBankPath, mixedPractice } from '../data/questionStructure'

/**
 * 從 JSON 載入題庫，並將 correct_answer（1-based）轉為 correctAnswer（0-based）
 */
export async function loadQuestionBank(path) {
  const response = await fetch(path)
  if (!response.ok) {
    throw new Error(`無法載入題庫: ${response.statusText}`)
  }
  const data = await response.json()

  if (data.questions && Array.isArray(data.questions)) {
    data.questions = data.questions.map((q) => {
      if (q.correctAnswer !== undefined) return q
      if (q.correct_answer === undefined) return q

      const { correct_answer, ...rest } = q
      let correctAnswerIndex = correct_answer
      if (typeof correct_answer === 'number' && correct_answer > 0) {
        correctAnswerIndex = correct_answer - 1
      }
      return { ...rest, correctAnswer: correctAnswerIndex }
    })
  }

  return data
}

export function filterQuestionsByRange(questions, start, end) {
  return questions.filter((q) => q.id >= start && q.id <= end)
}

/** Fisher–Yates 洗牌，每次開始測驗順序不同 */
export function shuffleQuestions(questions) {
  const shuffled = [...questions]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

/** 不放回隨機抽 n 題 */
export function sampleQuestions(questions, count) {
  if (count >= questions.length) return shuffleQuestions(questions)
  return shuffleQuestions(questions).slice(0, count)
}

/** 從指定章節全庫隨機抽 count 題 */
export async function loadChapterRandomQuestions(category, count) {
  const bank = await loadQuestionBank(getQuestionBankPath(category))
  return sampleQuestions(bank.questions || [], count)
}

/**
 * 依綜合練習設定，從各章隨機抽題後合併再洗牌。
 * 使用字串 id（章 key + 原題號）避免跨章題號衝突。
 */
export async function loadMixedPracticeQuestions() {
  const pools = await Promise.all(
    mixedPractice.samples.map(async ({ chapterKey, count }) => {
      const meta = chapters.find((ch) => ch.key === chapterKey)
      if (!meta) throw new Error(`未知章節：${chapterKey}`)
      const bank = await loadQuestionBank(getQuestionBankPath(meta.title))
      const sampled = sampleQuestions(bank.questions || [], count)
      return sampled.map((q) => ({
        ...q,
        sourceId: q.id,
        id: `${meta.key}-${q.id}`,
        chapterKey: meta.key,
        chapterTitle: meta.title,
      }))
    })
  )
  return shuffleQuestions(pools.flat())
}