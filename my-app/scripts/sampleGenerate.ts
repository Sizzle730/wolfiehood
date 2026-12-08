import nextEnv from "@next/env";
import { closeDatabase } from "@/db/db";
import { SampleDataGenerator } from "./sample/sampleDataGenerator";
import { readSampleConfig } from "./sample/sampleTypes";

nextEnv.loadEnvConfig(process.cwd());

async function main(): Promise<void> {
    const config = readSampleConfig(process.argv.slice(2));
    const generator = new SampleDataGenerator();
    await generator.run(config);
}

main()
    .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        console.log(`Generating sample data failed: ${message}`);
        process.exitCode = 1;
    })
    .finally(async () => {
        await closeDatabase();
    });