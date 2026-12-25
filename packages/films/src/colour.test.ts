import type { DeviceId } from '@storelit/schema'
import { expect, it } from 'vitest'
import { calledIn } from './index'

it('calls a device by what stands in its place, and not by what the film was made with', () => {
  const called = (id: string, device: DeviceId) => calledIn({ id, device })
  expect(called('phone', 'iphone')).toBe('phone')
  expect(called('phone', 'ipad')).toBe('tablet')
  expect(called('laptop', 'macbook-air')).toBe('laptop')
  expect(called('laptop', 'imac')).toBe('display')
  expect(called('phone', 'android-fold-open')).toBe('phone')
  expect(called('left', 'ipad')).toBe('left tablet')
  expect(called('window', 'window')).toBe('window')
})
