import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearCrashLog, crashReport, readCrashLog, recordCrash } from "./crashLog";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});
vi.stubGlobal("navigator", { userAgent: "test-agent" });

describe("crash log", () => {
  beforeEach(() => store.clear());

  it("records errors with the app version and a short stack", () => {
    recordCrash("screen", new Error("boom"));
    recordCrash("promise", "plain text reason");
    const list = readCrashLog();
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ where: "screen", message: "boom" });
    expect(list[0].version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(list[0].stack!.split("\n").length).toBeLessThanOrEqual(6);
    expect(list[1].message).toBe("plain text reason");
  });

  it("keeps only the last 20", () => {
    for (let i = 0; i < 25; i++) recordCrash("window", new Error(`e${i}`));
    const list = readCrashLog();
    expect(list).toHaveLength(20);
    expect(list[0].message).toBe("e5");
  });

  it("builds a plain-text report and can be cleared", () => {
    recordCrash("screen", new Error("boom"));
    const r = crashReport();
    expect(r).toContain("Device: test-agent");
    expect(r).toContain("Entries: 1");
    expect(r).toContain("boom");
    clearCrashLog();
    expect(readCrashLog()).toEqual([]);
  });

  it("survives a broken saved value", () => {
    store.set("forge:crash-log", "{not json");
    expect(readCrashLog()).toEqual([]);
  });
});
