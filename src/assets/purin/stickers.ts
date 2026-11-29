import purinGraduateUrl from './stickers/purin_graduate.png'
import purinQuizLoadingUrl from './stickers/purin_quiz_loading.png'
import purinRelaxingUrl from './stickers/purin_relaxing.png'
import purinSchoolUrl from './stickers/purin_school.png'
import purinStudyIconUrl from './stickers/purin_study_icon.png'
import purinStudyingUrl from './stickers/purin_studying.png'

export const PURIN_STICKERS = {
  'quiz-loading': purinQuizLoadingUrl,
  relaxing: purinRelaxingUrl,
  school: purinSchoolUrl,
  graduate: purinGraduateUrl,
  'study-icon': purinStudyIconUrl,
  studying: purinStudyingUrl,
} as const

export type PurinStickerName = keyof typeof PURIN_STICKERS

export type PurinStickerAnimation =
  | 'megaphone'
  | 'relax'
  | 'graduate'
  | 'march'
  | 'float'
  | 'emblem'
  | 'none'

export {
  purinGraduateUrl,
  purinQuizLoadingUrl,
  purinRelaxingUrl,
  purinSchoolUrl,
  purinStudyIconUrl,
  purinStudyingUrl,
}
