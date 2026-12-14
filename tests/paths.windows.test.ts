import { describe, expect, it, vi } from "vitest";

// Force Windows separators so these tests run on every platform.
vi.mock("node:path", async (importOriginal) => ({
	...(await importOriginal<typeof import("node:path")>()),
	sep: "\\",
}));

const { virtualizePaths, expandPaths } = await import("../src/core/paths.js");

const ctx = {
	projectRoot: "C:\\work\\demo",
	home: "C:\\Users\\dr_who",
	tmp: "C:\\Users\\dr_who\\AppData\\Local\\Temp",
};

describe("Windows paths in JSONL", () => {
	it("expands placeholders to valid JSON", () => {
		const out = expandPaths(
			'{"cwd":"${PROJECT_ROOT}","h":"${HOME}/x","t":"${TMP}/y"}',
			ctx,
		);
		expect(JSON.parse(out)).toEqual({
			cwd: "C:\\work\\demo",
			h: "C:\\Users\\dr_who/x",
			t: "C:\\Users\\dr_who\\AppData\\Local\\Temp/y",
		});
	});

	it("virtualizes paths and normalizes only their separators", () => {
		const line = JSON.stringify({
			cwd: "C:\\work\\demo\\src\\a.ts",
			lower: "c:\\work\\demo",
			slash: "C:/work/demo/src",
			tmp: "C:\\Users\\dr_who\\AppData\\Local\\Temp\\f",
		});
		expect(JSON.parse(virtualizePaths(line, ctx))).toEqual({
			cwd: "${PROJECT_ROOT}/src/a.ts",
			lower: "${PROJECT_ROOT}",
			slash: "${PROJECT_ROOT}/src",
			tmp: "${TMP}/f",
		});
	});

	it("leaves other JSON escapes untouched", () => {
		const line = JSON.stringify({ text: 'line 1\nsaid "hi" \\d+ \t D:\\x' });
		expect(virtualizePaths(line, ctx)).toBe(line);
	});

	it("handles a path followed by an escaped newline or quote", () => {
		const line = JSON.stringify({ text: 'in C:\\work\\demo\nand "C:\\work\\demo"' });
		expect(JSON.parse(virtualizePaths(line, ctx))).toEqual({
			text: 'in ${PROJECT_ROOT}\nand "${PROJECT_ROOT}"',
		});
	});

	it("does not match a path that is a prefix of another name", () => {
		const line = JSON.stringify({ p: "C:\\work\\demo_backup\\x" });
		expect(virtualizePaths(line, ctx)).toBe(line);
	});

	it("is stable over repeated pull and push", () => {
		const stored = '{"cwd":"${PROJECT_ROOT}/src","text":"a\\nb \\"c\\""}';
		expect(virtualizePaths(expandPaths(stored, ctx), ctx)).toBe(stored);
	});
});
