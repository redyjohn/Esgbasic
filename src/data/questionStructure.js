/** 依題號上限產生 50 題一組的範圍標籤 */
export function buildQuestionRanges(maxId, chunkSize = 50) {
  if (!maxId || maxId < 1) return []
  const ranges = []
  for (let start = 1; start <= maxId; start += chunkSize) {
    const end = Math.min(start + chunkSize - 1, maxId)
    ranges.push({
      start,
      end,
      label: `${start}-${end}題`,
    })
  }
  return ranges
}

export const chapters = [
  {
    key: 'chapter1',
    title: '第一章 永續基本概念',
    folder: 'Chapter1',
    hasQuestions: true,
    maxId: 382,
  },
  {
    key: 'chapter2',
    title: '第二章 永續資訊揭露',
    folder: 'Chapter2',
    hasQuestions: true,
    maxId: 396,
  },
  {
    key: 'chapter3',
    title: '第三章 永續風險管理與治理',
    folder: 'Chapter3',
    hasQuestions: true,
    maxId: 197,
  },
  {
    key: 'chapter4',
    title: '第四章 永續金融',
    folder: 'Chapter4',
    hasQuestions: true,
    maxId: 345,
  },
]

/** 與 taxiquiz 類似的三層結構：章節 → 題型 → 地區（此專案僅選擇題、無地區） */
export const questionStructure = Object.fromEntries(
  chapters.map((ch) => [
    ch.title,
    {
      選擇題: {
        '': ch.hasQuestions ? buildQuestionRanges(ch.maxId) : [],
      },
    },
  ])
)

const chapterByTitle = Object.fromEntries(chapters.map((ch) => [ch.title, ch]))

export function getChapterMeta(title) {
  return chapterByTitle[title]
}

export function getQuestionBankPath(category) {
  const meta = getChapterMeta(category)
  if (!meta) {
    throw new Error(`未知的章節：${category}`)
  }
  const base = import.meta.env.BASE_URL || '/'
  return `${base}data/${meta.folder}/MultipleChoice.json`
}

export function getQuestionBankId(category) {
  const meta = getChapterMeta(category)
  return meta ? meta.key : category
}

/**
 * 載入題庫後依最大 id 更新章節題組（供日後 ch2–4 填入 JSON 後自動展開）
 */
export async function resolveRangesForChapter(category) {
  const staticRanges = questionStructure[category]?.選擇題?.[''] ?? []
  if (staticRanges.length > 0) {
    return { ranges: staticRanges, count: staticRanges[staticRanges.length - 1]?.end ?? 0 }
  }

  try {
    const path = getQuestionBankPath(category)
    const res = await fetch(path)
    if (!res.ok) return { ranges: [], count: 0 }
    const data = await res.json()
    const questions = data.questions || []
    if (questions.length === 0) return { ranges: [], count: 0 }
    const maxId = Math.max(...questions.map((q) => q.id))
    return { ranges: buildQuestionRanges(maxId), count: questions.length }
  } catch {
    return { ranges: [], count: 0 }
  }
}