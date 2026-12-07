export class Random {
    private state: number;

    constructor(seed: number) {
        this.state = seed | 0;
    }

    next(): number {    // returns a number between 0 and 1
        this.state = (this.state + 0x6d2b79f5) | 0;
        let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    int(min: number, max: number): number {
        return min + Math.floor(this.next() * (max - min + 1));
    }

    chance(probability: number): boolean {
        return this.next() < probability;
    }

    pick<T>(items: T[]): T {
        return items[this.int(0, items.length - 1)];
    }

    shuffle<T>(items: T[]): T[] {
        const copy = [...items];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = this.int(0, i);
            const temporary = copy[i];
            copy[i] = copy[j];
            copy[j] = temporary;
        }
        return copy;
    }

    uuid(): string {
        const bytes: number[] = [];
        for (let i = 0; i <16; i++) {
            bytes.push(this.int(0, 255));
        }
        bytes[6] = (bytes[0] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;

        const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
}