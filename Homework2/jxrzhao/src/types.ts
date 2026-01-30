// Global types and interfaces are stored here.
export interface Margin {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
}

export interface ComponentSize {
    width: number;
    height: number;
}

export interface Point {
    readonly posX: number;
    readonly posY: number;
}

export interface Bar{
    readonly value: number;
}

export interface Athlete {
    id: string;
    name: string;
    sport: string;
    gender: string;
    country: string;
    age: number;
    x?: number;
    y?: number;
    vx?: number;
    vy?: number;
  }