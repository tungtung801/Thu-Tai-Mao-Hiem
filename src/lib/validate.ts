import type { Question, QuestionSet } from './game-types'

export interface ValidationResult {
  ok: boolean
  errors: string[]
  data?: QuestionSet
}

/**
 * Accepts the documented format:
 * { "title": "...", "questions": [ { id, question, options[], correctIndex, explanation? } ] }
 * and is forgiving about a bare array, numeric ids as strings, etc.
 */
export function parseQuestionSet(raw: string | unknown): ValidationResult {
  const errors: string[] = []
  let parsed: unknown = raw

  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch (err) {
      return { ok: false, errors: [`JSON không hợp lệ: ${(err as Error).message}`] }
    }
  }

  let title = 'Bộ câu hỏi Thử tài mạo hiểm'
  let list: unknown

  if (Array.isArray(parsed)) {
    list = parsed
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>
    if (typeof obj.title === 'string' && obj.title.trim()) title = obj.title.trim()
    list = obj.questions
  }

  if (!Array.isArray(list)) {
    return { ok: false, errors: ['Thiếu mảng "questions". Cấu trúc đúng: { "title": "...", "questions": [...] }'] }
  }
  if (list.length === 0) {
    return { ok: false, errors: ['Danh sách câu hỏi đang trống.'] }
  }
  if (list.length > 200) {
    errors.push('Chỉ hỗ trợ tối đa 200 câu hỏi — các câu dư đã bị bỏ qua.')
  }

  const questions: Question[] = []
  list.slice(0, 200).forEach((item, index) => {
    const at = `Câu ${index + 1}`
    if (!item || typeof item !== 'object') {
      errors.push(`${at}: không phải object.`)
      return
    }
    const q = item as Record<string, unknown>
    const text = typeof q.question === 'string' ? q.question.trim() : ''
    if (!text) {
      errors.push(`${at}: thiếu nội dung "question".`)
      return
    }
    if (!Array.isArray(q.options) || q.options.length < 2) {
      errors.push(`${at}: "options" phải là mảng có ít nhất 2 đáp án.`)
      return
    }
    const options = q.options.map((o) => String(o ?? '').trim())
    if (options.some((o) => !o)) {
      errors.push(`${at}: có đáp án bị để trống.`)
      return
    }
    if (options.length > 6) {
      errors.push(`${at}: tối đa 6 đáp án.`)
      return
    }
    const correctIndexRaw = Number(q.correctIndex)
    if (!Number.isInteger(correctIndexRaw) || correctIndexRaw < 0 || correctIndexRaw >= options.length) {
      errors.push(`${at}: "correctIndex" phải là số nguyên từ 0 đến ${options.length - 1}.`)
      return
    }
    questions.push({
      id: typeof q.id === 'string' || typeof q.id === 'number' ? q.id : index + 1,
      question: text,
      options,
      correctIndex: correctIndexRaw,
      explanation: typeof q.explanation === 'string' && q.explanation.trim() ? q.explanation.trim() : undefined,
    })
  })

  if (questions.length === 0) {
    return { ok: false, errors: errors.length ? errors : ['Không có câu hỏi hợp lệ nào.'] }
  }

  return { ok: errors.length === 0, errors, data: { title, questions } }
}

export function sampleJson(): string {
  return JSON.stringify(
    {
      title: 'Bộ câu hỏi Thử tài mạo hiểm',
      questions: [
        {
          id: 1,
          question: 'Thủ đô của Việt Nam là gì?',
          options: ['Đà Nẵng', 'Hà Nội', 'Hồ Chí Minh', 'Huế'],
          correctIndex: 1,
          explanation: 'Hà Nội là thủ đô của Việt Nam.',
        },
      ],
    },
    null,
    2,
  )
}
