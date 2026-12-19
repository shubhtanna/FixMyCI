const http = require("node:http");

test("talks to its own server", async () => {
  const server = http.createServer((_req, res) => res.end("pong"));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  const body = await (await fetch(`http://127.0.0.1:${port}/`)).text();
  await new Promise((r) => server.close(r));
  expect(body).toBe("pong");
});
