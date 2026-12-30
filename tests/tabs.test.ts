import { expect, it } from 'vitest'
import { targets } from '../src/features/tabs/actions'
const tabs = ['pinned', 'a', 'b', 'c']
const pins = new Set(['pinned'])
it('uses the context tab for ranges and protects pins', () => {
  expect(targets(tabs, pins, 'b', 'other')).toEqual(['a', 'c'])
  expect(targets(tabs, pins, 'b', 'left')).toEqual(['a'])
  expect(targets(tabs, pins, 'b', 'right')).toEqual(['c'])
  expect(targets(tabs, pins, 'b', 'all')).toEqual(['a', 'b', 'c'])
  expect(targets(tabs, pins, 'pinned', 'other')).toEqual(['a', 'b', 'c'])
})
it('does not act on a closed target', () => {
  expect(targets(tabs, pins, 'missing', 'all')).toEqual([])
  expect(targets(tabs, pins, 'missing', 'right')).toEqual([])
})
