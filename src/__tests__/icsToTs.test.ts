import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { execFileSync } from "child_process";

const makeIcs = (events: Array<{ start: string; end?: string; summary: string; categories?: string }>) => {
    const blocks = events.map((ev) => {
        const lines = [
            "BEGIN:VEVENT",
            `DTSTART;VALUE=DATE:${ev.start}`,
            ...(ev.end ? [`DTEND;VALUE=DATE:${ev.end}`] : []),
            `SUMMARY:${ev.summary}`,
            ...(ev.categories ? [`CATEGORIES:${ev.categories}`] : []),
            "END:VEVENT",
        ];
        return lines.join("\n");
    });
    return ["BEGIN:VCALENDAR", "VERSION:2.0", ...blocks, "END:VCALENDAR", ""].join("\n");
};

describe("scripts/icsToTs.ts subregion support", () => {
    const tempDirs: string[] = [];

    const createTempDir = (prefix: string) => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
        tempDirs.push(dir);
        return dir;
    };

    afterEach(() => {
        while (tempDirs.length > 0) {
            const dir = tempDirs.pop();
            if (dir && fs.existsSync(dir)) {
                fs.rmSync(dir, { recursive: true, force: true });
            }
        }
    });

    it("scans country subfolders, preserves identical holidays across subregions, and writes subregion?: string to types.ts", () => {
        const icsDir = createTempDir("ics-subregions-in-");
        const outDir = createTempDir("ics-subregions-out-");

        const deRoot = path.join(icsDir, "Germany");
        const deByDir = path.join(deRoot, "DE-BY");
        const deBeDir = path.join(deRoot, "DE-BE");
        fs.mkdirSync(deByDir, { recursive: true });
        fs.mkdirSync(deBeDir, { recursive: true });

        fs.writeFileSync(
            path.join(deRoot, "2026.ics"),
            makeIcs([{ start: "20261003", summary: "German Unity Day", categories: "National holiday" }]),
            "utf-8",
        );
        fs.writeFileSync(
            path.join(deByDir, "2026.ics"),
            makeIcs([{ start: "20260803", end: "20260806", summary: "Summer Break" }]),
            "utf-8",
        );
        fs.writeFileSync(
            path.join(deBeDir, "2026.ics"),
            makeIcs([{ start: "20260803", end: "20260805", summary: "Summer Break" }]),
            "utf-8",
        );

        execFileSync(
            "node",
            ["./scripts/icsToTs.ts", icsDir, `--outDir=${outDir}`, "--countries=DE", "--defaultType=School Holiday"],
            { cwd: process.cwd(), stdio: "pipe" },
        );

        const deContent = fs.readFileSync(path.join(outDir, "DE.ts"), "utf-8");
        expect(deContent).toContain("\"name\": \"German Unity Day\"");
        expect(deContent).toContain("\"subregion\": \"DE-BE\"");
        expect(deContent).toContain("\"subregion\": \"DE-BY\"");

        // Verify root holiday has no subregion while both subregions are kept
        const arrayMatch = deContent.match(/holidays:\s*(\[[\s\S]*\])\s*\}\s*as const;/);
        expect(arrayMatch).not.toBeNull();
        const parsed = JSON.parse(arrayMatch![1]) as Array<{ date: string; name: string; subregion?: string }>;
        expect(parsed).toHaveLength(3);
        expect(parsed.find(h => h.name === "German Unity Day")?.subregion).toBeUndefined();
        expect(parsed.filter(h => h.name === "Summer Break").map(h => h.subregion)).toEqual(["DE-BE", "DE-BY"]);

        const typesContent = fs.readFileSync(path.join(outDir, "types.ts"), "utf-8");
        expect(typesContent).toContain("subregion?: string;");
    });

    it("supports top-level CC-REGION folders and --append mode without deduplicating identical names across subregions", () => {
        const icsDir = createTempDir("ics-append-in-");
        const outDir = createTempDir("ics-append-out-");

        const initialDir = path.join(icsDir, "DE-BE");
        fs.mkdirSync(initialDir, { recursive: true });
        fs.writeFileSync(
            path.join(initialDir, "2026.ics"),
            makeIcs([{ start: "20261019", end: "20261024", summary: "Autumn Break" }]),
            "utf-8",
        );

        execFileSync(
            "node",
            ["./scripts/icsToTs.ts", icsDir, `--outDir=${outDir}`, "--countries=DE", "--defaultType=School Holiday"],
            { cwd: process.cwd(), stdio: "pipe" },
        );

        // Append DE-BY with the exact same date & holiday name
        const appendIcsDir = createTempDir("ics-append-in2-");
        const deByTop = path.join(appendIcsDir, "DE-BY");
        fs.mkdirSync(deByTop, { recursive: true });
        fs.writeFileSync(
            path.join(deByTop, "2026.ics"),
            makeIcs([{ start: "20261019", end: "20261025", summary: "Autumn Break" }]),
            "utf-8",
        );

        execFileSync(
            "node",
            ["./scripts/icsToTs.ts", appendIcsDir, `--outDir=${outDir}`, "--append", "--countries=DE", "--defaultType=School Holiday"],
            { cwd: process.cwd(), stdio: "pipe" },
        );

        const deContent = fs.readFileSync(path.join(outDir, "DE.ts"), "utf-8");
        const arrayMatch = deContent.match(/holidays:\s*(\[[\s\S]*\])\s*\}\s*as const;/);
        expect(arrayMatch).not.toBeNull();
        const parsed = JSON.parse(arrayMatch![1]) as Array<{ date: string; endDate?: string; name: string; subregion?: string }>;
        expect(parsed).toHaveLength(2);
        expect(parsed.find(h => h.subregion === "DE-BE")?.endDate).toBe("2026-10-23");
        expect(parsed.find(h => h.subregion === "DE-BY")?.endDate).toBe("2026-10-24");
    });
});
