export async function load(name: string): Promise<string> {
  const mod = (await import(`./plugins/${name}`)) as { run: () => string };
  return mod.run();
}
