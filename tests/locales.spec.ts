import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COPY } from '../src/locales/index.ts'

const LOCALES = ['en', 'zh', 'ru'] as const

test('every built-in locale ships a dictionary', () => {
  assert.deepEqual(Object.keys(COPY).sort(), [...LOCALES].sort())
})

test('all dictionaries share the same keys and no empty value', () => {
  const reference = Object.keys(COPY.en).sort()
  for (const locale of LOCALES) {
    const dictionary = COPY[locale] as Record<string, string>
    assert.deepEqual(Object.keys(dictionary).sort(), reference, locale)
    for (const [key, value] of Object.entries(dictionary)) {
      assert.equal(typeof value, 'string', `${locale}.${key}`)
      assert.notEqual(value.trim(), '', `${locale}.${key}`)
    }
  }
})

test('placeholders survive in every locale', () => {
  for (const locale of LOCALES) {
    const dictionary = COPY[locale] as Record<string, string>
    assert.match(dictionary.more, /\{count\}/, `${locale}.more`)
    assert.match(dictionary.existingWithSource, /\{source\}/, `${locale}.existingWithSource`)
  }
})
