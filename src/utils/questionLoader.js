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