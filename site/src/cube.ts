export const faces = ['U', 'R', 'F', 'D', 'L', 'B'] as const
export type Face = (typeof faces)[number]
export type Move = `${Face}${'' | "'" | '2'}`
export type Vector = readonly [number, number, number]
export const solved = faces.map((face) => face.repeat(9)).join('')
export const turnDuration = 300

export const faceDetails = {
  U: { name: 'Up', color: '#f5f5ef', colorName: 'white' },
  R: { name: 'Right', color: '#f04947', colorName: 'red' },
  F: { name: 'Front', color: '#21bd78', colorName: 'green' },
  D: { name: 'Down', color: '#ffdc55', colorName: 'yellow' },
  L: { name: 'Left', color: '#ff903d', colorName: 'orange' },
  B: { name: 'Back', color: '#4199fb', colorName: 'blue' },
}

const normals: Record<Face, Vector> = {
  U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1],
  D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1],
}

function position(face: Face, row: number, column: number): Vector {
  const x = column - 1
  const y = 1 - row
  switch (face) {
    case 'U': return [x, 1, -y]
    case 'R': return [1, y, -x]
    case 'F': return [x, y, 1]
    case 'D': return [x, -1, y]
    case 'L': return [-1, y, x]
    case 'B': return [-x, y, -1]
  }
}

export const stickers = faces.flatMap((face) =>
  Array.from({ length: 9 }, (_, index) => ({
    position: position(face, Math.floor(index / 3), index % 3),
    normal: normals[face],
  })),
)

export function turnSpec(move: Move) {
  const normal = normals[move[0] as Face]
  const axis = normal.findIndex((value) => value !== 0)
  const layer = normal[axis]
  const quarters = move.endsWith('2') ? 2 : move.endsWith("'") ? 1 : -1
  return { axis, layer, quarters: quarters * layer }
}

function rotate(vector: Vector, axis: number, quarters: number): Vector {
  const result = [...vector] as [number, number, number]
  const a = (axis + 1) % 3
  const b = (axis + 2) % 3
  for (let turn = 0; turn < (quarters + 4) % 4; turn++) {
    const component = result[a]
    result[a] = -result[b]
    result[b] = component
  }
  return result
}

const stickerKey = (position: Vector, normal: Vector) => `${position}:${normal}`
const stickerIndices = new Map(
  stickers.map(({ position, normal }, index) => [stickerKey(position, normal), index]),
)

// Permute facelets directly so manual turns also work while editing an incomplete state.
export function applyMove(state: string, move: Move): string {
  const { axis, layer, quarters } = turnSpec(move)
  const next = state.split('')
  stickers.forEach(({ position, normal }, index) => {
    if (position[axis] === layer) {
      const key = stickerKey(rotate(position, axis, quarters), rotate(normal, axis, quarters))
      next[stickerIndices.get(key)!] = state[index]
    }
  })
  return next.join('')
}

export function scrambleMoves(): Move[] {
  const moves: Move[] = []
  let previous = Math.floor(Math.random() * faces.length)
  const suffixes = ['', "'", '2'] as const
  for (let index = 0; index < 20; index++) {
    const face = (previous + 1 + Math.floor(Math.random() * 5)) % 6
    const suffix = suffixes[Math.floor(Math.random() * suffixes.length)]
    moves.push(`${faces[face]}${suffix}`)
    previous = face
  }
  return moves
}
