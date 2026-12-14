import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectProjectData } from "../src/adapters/claude-code/reader.js";
import { restoreProjectData } from "../src/adapters/claude-code/writer.js";
import { readCheckpoint, writeCheckpoint } from "../src/commands/checkpoint.js";

let mockProjectsDir = "";
let mockConfigPath = "";

vi.mock("../src/adapters/claude-code/paths.js", async (importOriginal) => ({
	...(await importOriginal<
		typeof import("../src/adapters/claude-code/paths.js")
	>()),
	getClaudeProjectsDir: () => mockProjectsDir,
	getProjectConfigPath: () => mockConfigPath,
}));

describe("binary tool results", () => {
	let tempDir: string;

	beforeEach(async () => {
		tempDir = await mkdtemp(join(tmpdir(), "baton-binary-test-"));
		mockConfigPath = join(tempDir, "project-config.json");
	});

	afterEach(async () => {
		await rm(tempDir, { recursive: true, force: true });
	});

	it("survive push and pull byte for byte", async () => {
		// JPEG header followed by every byte value, most of it invalid UTF-8
		const image = Buffer.from([
			0xff,
			0xd8,
			0xff,
			0xe0,
			...Array.from({ length: 256 }, (_, i) => i),
		]);
		const resultPath = join("-test-project", "s1", "tool-results", "shot.jpg");

		// Push: local storage -> checkpoint
		mockProjectsDir = join(tempDir, "machine-a");
		await mkdir(join(mockProjectsDir, "-test-project", "s1", "tool-results"), {
			recursive: true,
		});
		await writeFile(join(mockProjectsDir, "-test-project", "s1.jsonl"), "{}\n");
		await writeFile(join(mockProjectsDir, resultPath), image);
		const checkpointDir = join(tempDir, "checkpoint");
		await writeCheckpoint(
			checkpointDir,
			{ projectId: "abc", gitRemote: "url" },
			await collectProjectData("/test/project"),
		);

		// Pull: checkpoint -> another machine's local storage
		mockProjectsDir = join(tempDir, "machine-b");
		const data = await readCheckpoint(checkpointDir);
		if (!data) throw new Error("checkpoint not found");
		await restoreProjectData("/test/project", data);

		const restored = await readFile(join(mockProjectsDir, resultPath));
		expect(restored.equals(image)).toBe(true);
	});
});
