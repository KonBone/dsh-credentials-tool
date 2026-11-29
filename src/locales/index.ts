/** Card copy for every built-in client locale. */

/** One dictionary's keys; every locale must provide them all. */
export type CardKey =
  | 'strip'
  | 'more'
  | 'intro'
  | 'nameLabel'
  | 'nameHint'
  | 'secretLabel'
  | 'show'
  | 'hide'
  | 'reveal'
  | 'conceal'
  | 'save'
  | 'overwrite'
  | 'cancel'
  | 'existing'
  | 'existingWithSource'
  | 'invalidRef'
  | 'emptySecret'
  | 'tooLong'
  | 'busy'
  | 'failed'

/** Dictionaries keyed by locale id. */
export const COPY = {
  en: {
    strip: "Secret requested",
    more: "and {count} more",
    intro: "The agent will not see the value — it is stored under the reference name.",
    nameLabel: "Reference name",
    nameHint: "An environment variable name, for example GITHUB_TOKEN.",
    secretLabel: "Secret",
    show: "Show",
    hide: "Hide",
    reveal: "Show secret",
    conceal: "Hide secret",
    save: "Save",
    overwrite: "Overwrite",
    cancel: "Cancel",
    existing: "A secret with this name is already configured. Saving replaces it.",
    existingWithSource: "A secret with this name is already configured (source: {source}). Saving replaces it.",
    invalidRef: "Use an environment variable name: letters, digits and \"_\", not starting with a digit.",
    emptySecret: "The secret cannot be empty.",
    tooLong: "The value is too long.",
    busy: "Saving…",
    failed: "The secret could not be stored.",
  },
  zh: {
    strip: "请求密钥",
    more: "还有 {count} 个",
    intro: "代理不会看到该值——它只按引用名称保存。",
    nameLabel: "引用名称",
    nameHint: "环境变量名称，例如 GITHUB_TOKEN。",
    secretLabel: "密钥",
    show: "显示",
    hide: "隐藏",
    reveal: "显示密钥",
    conceal: "隐藏密钥",
    save: "保存",
    overwrite: "覆盖",
    cancel: "取消",
    existing: "已配置使用此名称的密钥。保存将替换现有值。",
    existingWithSource: "已配置使用此名称的密钥（来源：{source}）。保存将替换现有值。",
    invalidRef: "请使用环境变量名称：字母、数字和“_”，不能以数字开头。",
    emptySecret: "密钥不能为空。",
    tooLong: "值过长。",
    busy: "正在保存…",
    failed: "无法保存密钥。",
  },
  ru: {
    strip: "Требуется секрет",
    more: "и ещё {count}",
    intro: "Агент не увидит значение — оно сохранится под именем ссылки.",
    nameLabel: "Имя ссылки",
    nameHint: "Имя переменной окружения, например GITHUB_TOKEN.",
    secretLabel: "Секрет",
    show: "Показать",
    hide: "Скрыть",
    reveal: "Показать секрет",
    conceal: "Скрыть секрет",
    save: "Сохранить",
    overwrite: "Перезаписать",
    cancel: "Отмена",
    existing: "Секрет с таким именем уже настроен. Сохранение заменит значение.",
    existingWithSource: "Секрет с таким именем уже настроен (источник: {source}). Сохранение заменит значение.",
    invalidRef: "Имя должно быть именем переменной окружения: латиница, цифры и «_», не с цифры.",
    emptySecret: "Секрет не может быть пустым.",
    tooLong: "Слишком длинное значение.",
    busy: "Сохраняем…",
    failed: "Не удалось сохранить секрет.",
  },
} satisfies Record<string, Record<CardKey, string>>

export type CardLocale = keyof typeof COPY
