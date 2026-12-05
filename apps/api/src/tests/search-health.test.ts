import { it, expect } from "bun:test";
import { SearchFailureWindow } from "../search-health";

it("alerts only above five percent after100 outcomes and expires the five-minute window", () => {
  const meter = new SearchFailureWindow();
  for (let i = 0; i < 99; i++)
    expect(meter.record(i < 5, 1000)).toBeUndefined();
  expect(meter.record(false, 1000)).toBeUndefined();
  expect(meter.record(true, 1000)).toEqual({
    requests: 101,
    failures: 6,
    windowSeconds: 300,
  });
  expect(meter.record(true, 1000)).toBeUndefined();
  expect(meter.record(true, 301000)).toBeUndefined();
});
