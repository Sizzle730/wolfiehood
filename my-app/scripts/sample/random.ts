
export class Random {   // uses mulberry32 prng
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
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;

        const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
}

export class PopularityPicker {
    private cumulative: number[] = []; // cumulative[i] is the weights of items 0 to i added up

    constructor(count: number, steepness: number) {
        let runningTotal = 0;
        for (let i = 0; i < count; i++) {
            runningTotal += 1 / Math.pow(i + 1, steepness);
            this.cumulative.push(runningTotal);
        }
    }

    private total(): number {
        return this.cumulative[this.cumulative.length - 1];
    }

    pick(random: Random): number {  // binary search yay
        const target = random.next() * this.total();

        let low = 0;
        let high = this.cumulative.length - 1;
        while (low < high) {
            const middle = Math.floor((low + high) / 2);
            if (this.cumulative[middle] > target) {
                high = middle;
            }
            else {
                low = middle + 1;
            }
        }
        return low;
    }

    shareOf(index: number): number {    // the fraction of picks item i gets
        const previous = index === 0 ? 0 : this.cumulative[index - 1];
        return (this.cumulative[index] - previous) / this.total();
    }
}

// splits total amount among count number of people
// everyone gets a minimum amount and the most of the rest of it goes to the popular ones
export function splitByPopularity(total: number, count: number, min: number, steepness: number): number[] {
    const picker = new PopularityPicker(count, steepness);
    const extra = Math.max(0, total - min * count);

    const counts: number[] = [];
    for (let i = 0; i < count; i++) {
        counts.push(min + Math.round(extra * picker.shareOf(i)));
    }

    return counts;
}