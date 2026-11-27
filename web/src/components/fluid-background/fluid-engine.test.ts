import { describe, expect, it } from 'vitest'
import { getFluidGridDimensions } from './fluid-engine'

describe('getFluidGridDimensions', () => {
  it('increases simulation detail for high-density displays without exceeding the performance cap', () => {
    expect(getFluidGridDimensions(1600, 900, 1)).toEqual({ width: 256, height: 144 })
    expect(getFluidGridDimensions(1600, 900, 2)).toEqual({ width: 320, height: 180 })
  })
})
