import { withTransaction } from "@/db/db";
import { printSummary, SampleDataGenerator } from "./sampleDataGenerator";
import { SampleConfig } from "./sampleTypes";
import { clearUserData } from "./sampleDataRepository";

export class SampleDataReset {
    private generator: SampleDataGenerator;

    constructor(generator: SampleDataGenerator = new SampleDataGenerator()) {
        this.generator = generator;
    }

    async run(config: SampleConfig): Promise<void> {
        const startedAt = Date.now();
        const summary = await withTransaction(async (tx) => {
            await clearUserData(tx);
            return this.generator.generate(tx, config);
        });
        
        printSummary(summary, config, startedAt);
    }
}