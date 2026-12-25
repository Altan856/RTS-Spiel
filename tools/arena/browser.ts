/** Öffnet eine Werkzeugseite im Headless-Browser. */
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { RAW } from './sources.ts';

const ROOT = new URL('../../', import.meta.url).pathname;

export interface ToolPage {
  evaluate<A, R>(run: (argument: A) => R, argument: A): Promise<Awaited<R>>;
}

export async function withBrowser(file: string, ready: string, work: (open: () => Promise<ToolPage & { close(): Promise<void> }>) => Promise<void>): Promise<void> {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const server = await createServer({ root: ROOT, server: { port: 5290, fs: { allow: [ROOT, RAW] } }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    await work(async () => {
      const page = await browser.newPage();
      page.on('pageerror', (e: Error) => console.error(e.message));
      page.on('console', (m: { type(): string; text(): string }) => m.type() === 'error' && console.error(m.text().slice(0, 600)));
      await page.goto(`http://localhost:5290/tools/arena/${file}`);
      await page.waitForFunction((name: string) => name in window, ready);
      return page;
    });
  } finally {
    await browser.close();
    await server.close();
  }
}

export const decode = (url: string): Buffer => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
