import AsyncStorage from "@react-native-async-storage/async-storage";
import { searchHistory, globalSearchScope } from "../search-history";
const intent = (query: string) => ({ query, scope: globalSearchScope() });
const key = (o: string) => `search-history:v1:${o}`;
it("keeps only ten committed canonical intents and expires old records", async () => {
  const owner = "history-retention";
  for (let n = 0; n < 12; n++)
    await searchHistory.commit(owner, intent(`query ${n}`), () => true);
  await searchHistory.commit(owner, intent("  query 11 "), () => true);
  const records = await searchHistory.load(owner);
  expect(records).toHaveLength(10);
  expect(records[0].intent.query).toBe("  query 11 ");
  await AsyncStorage.setItem(
    key(owner),
    JSON.stringify({
      version: 1,
      ownerId: owner,
      records: [
        { intent: intent("expired"), committedAt: "2020-01-01" },
        { intent: intent("future"), committedAt: "2099-01-01" },
      ],
    }),
  );
  expect(await searchHistory.load(owner)).toEqual([]);
});
it("fences pending loads and queued commits synchronously when deletion starts", async () => {
  const owner = "history-race";
  await searchHistory.commit(owner, intent("private"), () => true);
  const original = AsyncStorage.getItem.bind(AsyncStorage);
  let release!: (value: string | null) => void;
  const getItem = AsyncStorage.getItem as jest.Mock;
  const implementation = getItem.getMockImplementation();
  getItem.mockImplementationOnce(() => new Promise((r) => (release = r)));
  const loading = searchHistory.load(owner);
  await Promise.resolve();
  await Promise.resolve();
  const queued = searchHistory.commit(owner, intent("queued"), () => true);
  const removing = searchHistory.remove(owner);
  release(null);
  await loading;
  await queued;
  await removing;
  getItem.mockImplementation(implementation!);
  expect(await searchHistory.load(owner)).toEqual([]);
  expect(await original(key(owner))).toContain('"records":[]');
});
it("quarantines failed purge through sign-in and retry, and serializes late dispatched writes ahead of deletion", async () => {
  const owner = "history-purge";
  await searchHistory.commit(owner, intent("private"), () => true);
  const removeItem = AsyncStorage.removeItem as jest.Mock;
  const implementation = removeItem.getMockImplementation();
  removeItem.mockRejectedValueOnce(new Error("disk failure"));
  await expect(searchHistory.purge(owner)).rejects.toThrow("disk failure");
  expect(searchHistory.quarantined(owner)).toBe(true);
  await expect(searchHistory.load(owner)).rejects.toThrow(
    "HISTORY_PURGE_FAILED",
  );
  await searchHistory.commit(owner, intent("replay"), () => true);
  removeItem.mockImplementation(implementation!);
  await searchHistory.purge(owner);
  expect(await searchHistory.load(owner)).toEqual([]);
});
it("never reads a foreign or corrupt namespace", async () => {
  const owner = "history-corrupt";
  for (const value of [
    "broken",
    JSON.stringify({ version: 2, ownerId: owner, records: [] }),
    JSON.stringify({
      version: 1,
      ownerId: "other",
      records: [
        { intent: intent("secret"), committedAt: new Date().toISOString() },
      ],
    }),
  ]) {
    await AsyncStorage.setItem(key(owner), value);
    expect(await searchHistory.load(owner)).toEqual([]);
  }
});
it.each(["read", "write"])(
  "quarantines a failed %s during individual removal until owner-bound retry",
  async (failure) => {
    const owner = `history-remove-${failure}`;
    await searchHistory.commit(
      owner,
      intent("sensitive prior query"),
      () => true,
    );
    const getItem = AsyncStorage.getItem as jest.Mock;
    const setItem = AsyncStorage.setItem as jest.Mock;
    const readImplementation = getItem.getMockImplementation()!;
    const writeImplementation = setItem.getMockImplementation()!;
    if (failure === "read") {
      getItem.mockImplementationOnce(() =>
        Promise.reject(new Error("read failure")),
      );
    } else {
      setItem.mockImplementation((storageKey, value) =>
        storageKey === key(owner)
          ? Promise.reject(new Error("write failure"))
          : writeImplementation(storageKey, value),
      );
    }
    const removing = searchHistory.remove(
      owner,
      intent("sensitive prior query"),
    );
    const synchronouslyQuarantined = searchHistory.quarantined(owner);
    const rejected = await removing.catch((error: Error) => error.message);
    getItem.mockImplementation(readImplementation);
    setItem.mockImplementation(writeImplementation);
    expect(rejected).toBe("HISTORY_PURGE_FAILED");
    expect(synchronouslyQuarantined).toBe(true);
    expect(await AsyncStorage.getItem(`${key(owner)}:pending-purge`)).toBe("1");
    await expect(searchHistory.load(owner)).rejects.toThrow(
      "HISTORY_PURGE_FAILED",
    );
    await searchHistory.commit(owner, intent("blocked replay"), () => true);
    await searchHistory.commit(
      `${owner}-other`,
      intent("other owner's query"),
      () => true,
    );
    expect(await searchHistory.load(`${owner}-other`)).toHaveLength(1);
    await searchHistory.purge(owner);
    expect(searchHistory.quarantined(owner)).toBe(false);
    expect(await searchHistory.load(owner)).toEqual([]);
  },
);
it("a successful current individual removal clears its quarantine marker and preserves other recents", async () => {
  const owner = "history-remove-success";
  await searchHistory.commit(owner, intent("remove"), () => true);
  await searchHistory.commit(owner, intent("keep"), () => true);
  await searchHistory.remove(owner, intent("remove"));
  expect(searchHistory.quarantined(owner)).toBe(false);
  expect(await AsyncStorage.getItem(`${key(owner)}:pending-purge`)).toBeNull();
  expect(
    (await searchHistory.load(owner)).map((recent) => recent.intent.query),
  ).toEqual(["keep"]);
});
it("an older purge acknowledgement cannot lift quarantine for a newer failed removal", async () => {
  const owner = "history-deletion-generation";
  await searchHistory.commit(owner, intent("private"), () => true);
  const removeItem = AsyncStorage.removeItem as jest.Mock;
  const implementation = removeItem.getMockImplementation()!;
  let release!: () => void;
  removeItem.mockImplementationOnce(
    (storageKey) =>
      new Promise<void>((resolve) => {
        release = async () => {
          await implementation(storageKey);
          resolve();
        };
      }),
  );
  const older = searchHistory.purge(owner);
  for (let n = 0; n < 8; n++) await Promise.resolve();
  const getItem = AsyncStorage.getItem as jest.Mock;
  const readImplementation = getItem.getMockImplementation()!;
  getItem.mockImplementationOnce(() =>
    Promise.reject(new Error("read failure")),
  );
  const newer = searchHistory.remove(owner, intent("private"));
  release();
  await older;
  const quarantinedAfterOlderAcknowledgement = searchHistory.quarantined(owner);
  const rejected = await newer.catch((error: Error) => error.message);
  getItem.mockImplementation(readImplementation);
  removeItem.mockImplementation(implementation);
  expect(rejected).toBe("HISTORY_PURGE_FAILED");
  expect(quarantinedAfterOlderAcknowledgement).toBe(true);
  await expect(searchHistory.load(owner)).rejects.toThrow(
    "HISTORY_PURGE_FAILED",
  );
  await searchHistory.purge(owner);
  expect(searchHistory.quarantined(owner)).toBe(false);
});
