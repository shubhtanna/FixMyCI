test("calls a service it does not own", async () => {
  // Nothing listens on this loopback port, so this fails fast without real network access.
  await expect(fetch("http://127.0.0.1:39999/")).rejects.toThrow();
});
