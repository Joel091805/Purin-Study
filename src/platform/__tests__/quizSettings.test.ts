import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_QUIZ_SETTINGS,
  loadQuizSettings,
  saveQuizSettings,
} from '../quizSettings'

const STORAGE_KEY = 'purin_quiz_settings_v1'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
  }
}

describe('quizSettings', () => {
  const originalWindow = globalThis.window
  let mockStorage: Storage

  beforeEach(() => {
    mockStorage = createMemoryStorage()
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: mockStorage },
      configurable: true,
      writable: true,
    })
  })

  afterEach(() => {
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, 'window')
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      })
    }
  })

  it('migrates legacy questionStyle values transparently to StudyFormat', () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['mixed', 'smart_mix'],
      ['mcq_only', 'mcq'],
      ['typing_preferred', 'typing'],
      ['flashcards_only', 'flashcards'],
    ]

    for (const [legacyStyle, expectedFormat] of cases) {
      mockStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ questionStyle: legacyStyle, cardScope: 'all' }),
      )
      expect(loadQuizSettings()).toEqual({
        studyFormat: expectedFormat,
        cardScope: 'all',
      })
    }
  })

  it('sanitizes invalid values and corrupt JSON safely to defaults', () => {
    mockStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        studyFormat: 'not_a_real_mode',
        cardScope: 'everywhere',
      }),
    )
    expect(loadQuizSettings()).toEqual(DEFAULT_QUIZ_SETTINGS)

    mockStorage.setItem(STORAGE_KEY, '{invalid json')
    expect(loadQuizSettings()).toEqual(DEFAULT_QUIZ_SETTINGS)

    mockStorage.setItem(STORAGE_KEY, 'null')
    expect(loadQuizSettings()).toEqual(DEFAULT_QUIZ_SETTINGS)
  })

  it('round-trips valid QuizSettings through saveQuizSettings and loadQuizSettings', () => {
    saveQuizSettings({
      studyFormat: 'fill_blanks',
      cardScope: 'shuffle_all',
    })

    expect(loadQuizSettings()).toEqual({
      studyFormat: 'fill_blanks',
      cardScope: 'shuffle_all',
    })
  })
})
