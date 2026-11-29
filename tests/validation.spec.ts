import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  isAcceptableSecret,
  isCredentialRef,
  MAX_DESCRIPTION_LENGTH,
  MAX_SECRET_LENGTH,
  sanitizeDescription,
} from '../src/validation.ts'

test('accepts POSIX environment variable names as references', () => {
  for (const value of ['GITHUB_TOKEN', '_PRIVATE', 'A1_b2', 'X']) {
    assert.equal(isCredentialRef(value), true, value)
  }
})

test('rejects references outside the grammar', () => {
  for (const value of ['', '1TOKEN', 'A-B', 'A B', 'A/B', 'токен', 'A'.repeat(129)]) {
    assert.equal(isCredentialRef(value), false, value)
  }
  assert.equal(isCredentialRef(undefined), false)
  assert.equal(isCredentialRef(42), false)
})

test('description is trimmed, flattened, and capped', () => {
  assert.equal(sanitizeDescription('  Needed for the issue list.  '), 'Needed for the issue list.')
  assert.equal(sanitizeDescription('line one\nline two\tend'), 'line one line two end')
  assert.equal(sanitizeDescription('x'.repeat(400)).length, MAX_DESCRIPTION_LENGTH)
  assert.equal(sanitizeDescription(undefined), '')
  assert.equal(sanitizeDescription('   '), '')
})

test('a stored secret must be non-blank and within the limit', () => {
  assert.equal(isAcceptableSecret('  token with spaces  '), true)
  assert.equal(isAcceptableSecret(''), false)
  assert.equal(isAcceptableSecret('   '), false)
  assert.equal(isAcceptableSecret('x'.repeat(MAX_SECRET_LENGTH)), true)
  assert.equal(isAcceptableSecret('x'.repeat(MAX_SECRET_LENGTH + 1)), false)
  assert.equal(isAcceptableSecret(undefined), false)
})
