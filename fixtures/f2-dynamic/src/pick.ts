export function pick(name: string): { name: string } {
  const dir = "./legacy/";
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require(dir + name) as { name: string };
}
