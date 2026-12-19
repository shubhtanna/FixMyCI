test("token is optional", () =>
  expect(process.env.API_TOKEN === undefined || process.env.API_TOKEN.length > 0).toBe(true));
