import { describe, expect, it } from 'vitest'
import { SPINE_HEIGHT, bookFootprint, layoutRowTilts, type ShelfBookBox } from './book-look.ts'

const boxes = (count: number): ShelfBookBox[] =>
  Array.from({ length: count }, (_, index) => ({ id: `book-${index}`, width: 22 + (index % 5) }))

const topShift = (degrees: number) => Math.abs(SPINE_HEIGHT * Math.sin((degrees * Math.PI) / 180))

describe('layoutRowTilts', () => {
  it('keeps a lone book upright', () => {
    expect(layoutRowTilts([{ id: 'solo', width: 24 }])).toEqual([0])
  })

  it('returns no tilts for an empty row', () => {
    expect(layoutRowTilts([])).toEqual([])
  })

  it('leans only onto a support and keeps the top shift inside that support', () => {
    for (let count = 2; count <= 8; count += 1) {
      const row = boxes(count)
      const tilts = layoutRowTilts(row)
      expect(tilts).toHaveLength(count)
      expect(tilts[count - 1] ?? 0).toBeLessThanOrEqual(0)
      tilts.forEach((tilt, index) => {
        if (tilt > 0) {
          expect(index).toBeLessThan(count - 1)
          expect(tilts[index + 1]).toBe(0)
          expect(topShift(tilt)).toBeLessThan(row[index + 1]?.width ?? 0)
        }
        if (tilt < 0) {
          const support = index === 0 ? (row[index]?.width ?? 0) : (row[index - 1]?.width ?? 0)
          expect(topShift(tilt)).toBeLessThan(support)
          if (index > 0) {
            expect(tilts[index - 1] ?? 0).toBeLessThanOrEqual(0)
          }
        }
        if (tilt < 0) {
          expect(tilts[index + 1] ?? 0).toBeLessThanOrEqual(0)
        }
      })
    }
  })

  it('reserves the corner-to-corner box of a leaning book, including the air', () => {
    const upright = bookFootprint(24, 0)
    expect(upright).toEqual({ slotWidth: 24, offsetX: 0 })

    const left = bookFootprint(24, -3)
    const right = bookFootprint(24, 3)
    expect(left.slotWidth).toBeGreaterThan(24)
    expect(left.offsetX).toBeGreaterThan(0)
    expect(right.slotWidth).toBeGreaterThan(24)
    expect(right.offsetX).toBe(0)
    expect(left.slotWidth).toBe(right.slotWidth)

    const cornersInside = (width: number, tiltDeg: number) => {
      const footprint = bookFootprint(width, tiltDeg)
      const originX = tiltDeg < 0 ? 0 : width
      const radians = (tiltDeg * Math.PI) / 180
      const cos = Math.cos(radians)
      const sin = Math.sin(radians)
      const rotateX = (x: number, y: number) => originX + (x - originX) * cos - (y - SPINE_HEIGHT) * sin
      const xs = [rotateX(0, 0), rotateX(width, 0), rotateX(0, SPINE_HEIGHT), rotateX(width, SPINE_HEIGHT)].map(
        (x) => x + footprint.offsetX,
      )
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(0)
      expect(Math.max(...xs)).toBeLessThanOrEqual(footprint.slotWidth)
    }
    cornersInside(24, -3)
    cornersInside(24, 3)
    cornersInside(21, -4)
    cornersInside(25, 4)
  })

  it('does not let the shelf-470 row lean away from its neighbour', () => {
    const row = [
      { id: '819a6037-40f2-4d73-a90d-fa04d01bd407', width: 21 },
      { id: '3fdac816-2ed9-4069-b526-545e20f9d663', width: 21 },
      { id: 'b93e46ed-cecb-4582-a46e-60b02d3e19bc', width: 25 },
      { id: '0a463c6a-1c3d-4cef-847b-f1055dde9317', width: 23 },
      { id: '82fa5ca7-8d99-4185-91d1-90930cd921a7', width: 24 },
      { id: '4ef78fd6-03d8-4f5c-a106-b6c502e8e9a5', width: 21 },
    ]
    const tilts = layoutRowTilts(row)
    tilts.forEach((tilt, index) => {
      if (tilt < 0) {
        expect(tilts[index + 1] ?? 0).toBeLessThanOrEqual(0)
      }
    })
  })
})
