test("a key the test sets itself is not an input", () => {
  process.env.ORANGE_MODE = "test";
  expect(process.env.ORANGE_MODE).toBe("test");
});
