import { TILE_FLOOR, TILE_SHELF, TILE_WALL } from '@sodoroom/shared'

export type RoomTemplate = {
  id: string
  rows: string[]
}

export const ROOM_TEMPLATES: RoomTemplate[] = [
  {
    id: 'hall',
    rows: [
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#......S.......#',
      '#..............#',
      '#..............#',
      '#..............#',
      '################',
    ],
  },
  {
    id: 'ell',
    rows: [
      '##########......',
      '#........#......',
      '#........#......',
      '#........#......',
      '#........#######',
      '#..............#',
      '#..............#',
      '#....S.........#',
      '################',
    ],
  },
  {
    id: 'library',
    rows: [
      '##################',
      '#S....S....S....S#',
      '#................#',
      '#................#',
      '#................#',
      '#S..............S#',
      '#................#',
      '#................#',
      '#S....S....S....S#',
      '##################',
    ],
  },
  {
    id: 'cross',
    rows: [
      '......####......',
      '......#..#......',
      '......#..#......',
      '#######..#######',
      '#..............#',
      '#......S.......#',
      '#######..#######',
      '......#..#......',
      '......#..#......',
      '......####......',
    ],
  },
  {
    id: 'cave',
    rows: [
      '....########....',
      '..###......###..',
      '.##..........##.',
      '##............##',
      '#......S.......#',
      '##............##',
      '.##..........##.',
      '..###......###..',
      '....########....',
    ],
  },
  {
    id: 'gallery',
    rows: [
      '########################',
      '#......................#',
      '#..S................S..#',
      '#......................#',
      '#......................#',
      '########################',
    ],
  },
]

export const parseTemplate = (template: RoomTemplate) => {
  const height = template.rows.length
  const width = template.rows[0]?.length ?? 0
  const tiles = new Uint8Array(width * height)
  const shelves: Array<{ lx: number; ly: number }> = []
  template.rows.forEach((row, ly) => {
    for (let lx = 0; lx < width; lx += 1) {
      const cell = row[lx] ?? '#'
      const index = ly * width + lx
      if (cell === '.' || cell === 'S') {
        tiles[index] = cell === 'S' ? TILE_SHELF : TILE_FLOOR
        if (cell === 'S') {
          shelves.push({ lx, ly })
        }
      } else {
        tiles[index] = TILE_WALL
      }
    }
  })
  return { width, height, tiles, shelves }
}
