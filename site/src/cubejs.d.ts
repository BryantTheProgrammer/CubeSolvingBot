declare module 'cubejs' {
  export default class Cube {
    static fromString(facelets: string): Cube
    static initSolver(): void
    cp: number[]
    co: number[]
    ep: number[]
    eo: number[]
    asString(): string
    move(algorithm: string): Cube
    solve(): string
  }
}

declare module '@cubesolvingbot/solver-engine' {
  import Cube from 'cubejs'

  export default Cube
}
