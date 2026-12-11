import type {Profile} from '../registry'

export default {
  name:'試験剣士', difficulty:'初心者向け', family:'greatsword',
  thumbnail:'hunters/greatsword.webp', aliases:['試験用剣士'],
  trait:'大剣の既存操作を使用する。',
  controls:'斬撃を押して攻撃。技3で試験波。溜め斬りは長押しして離す。',
} satisfies Profile
