import nextEnv from "@next/env";
import { closeDatabase } from "@/db/db";
import { readSampleConfig } from "./sample/sampleTypes";
import { SampleDataReset } from "./sample/sampleDataReset";

nextEnv.loadEnvConfig(process.cwd());

async function main(): Promise<void> {
    const config = readSampleConfig(process.argv.slice(2));
    const reset = new SampleDataReset();
    await reset.run(config);
}

main()
    .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Resetting sample data failed: ${message}`);
        process.exitCode = 1;
    })
    .finally(async () => {
        await closeDatabase();
    });