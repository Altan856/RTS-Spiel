/**
 * Macht aus dem fertigen Bau in `dist/` die Projekte für die Apps. Läuft auf GitHub, siehe `.github/workflows/apps.yml`.
 * Aufruf: `node app/prepare.ts android|pc|symbole`. Alles entsteht in `app/build/`, das gehört nicht ins Repository.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { GAME_NAME } from '../src/data/game.ts';

const root = new URL('..', import.meta.url).pathname;
const build = `${root}app/build/`;
const short = GAME_NAME.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Kennung im Store. Nach der ersten Veröffentlichung darf sie sich nie mehr ändern. */
const appId = `spiel.${short}.app`;
const { version } = JSON.parse(readFileSync(`${root}package.json`, 'utf8')) as { version?: string };

const fresh = (dir: string): void => {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
};
const json = (file: string, value: unknown): void => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

const wanted = process.argv[2];
if (!existsSync(`${root}dist/index.html`)) throw new Error('Erst bauen: npm run build');

if (wanted === 'android') {
  const dir = `${build}android-app/`;
  fresh(dir);
  cpSync(`${root}dist`, `${dir}www`, { recursive: true });
  // Handys benutzen nur die kleinen Texturen, die großen bleiben draußen
  const files = `${dir}www/assets/`;
  for (const f of readdirSync(files)) if (f.endsWith('.klein.webp')) rmSync(`${files}${f.replace('.klein.webp', '.webp')}`);
  json(`${dir}package.json`, { name: short, version: version ?? '0.1.0', private: true, dependencies: { '@capacitor/android': '9.2.1', '@capacitor/cli': '9.2.1', '@capacitor/core': '9.2.1' } });
  json(`${dir}capacitor.config.json`, { appId, appName: GAME_NAME, webDir: 'www', backgroundColor: '#060d11', android: { allowMixedContent: false } });
} else if (wanted === 'symbole') {
  // Nach `cap add android`: eigenes Symbol, Vollbild und wach bleiben
  const main = `${build}android-app/android/app/src/main/`;
  for (const [name, size] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]] as const) {
    for (const file of ['ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground']) {
      const inner = file === 'ic_launcher_foreground' ? Math.round(size * 2.25) : size;
      await sharp(`${root}public/symbol-512.png`).resize(inner, inner).png().toFile(`${main}res/mipmap-${name}/${file}.png`);
    }
  }
  const java = `${main}java/${appId.replaceAll('.', '/')}/`;
  const file = readdirSync(java).find((f) => f.startsWith('MainActivity'))!;
  writeFileSync(`${java}${file}`, `package ${appId};

import android.os.Bundle;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/** Vollbild ohne Leisten, der Bildschirm bleibt beim Spielen an. */
public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    hideBars();
  }

  @Override
  public void onWindowFocusChanged(boolean focused) {
    super.onWindowFocusChanged(focused);
    if (focused) hideBars();
  }

  private void hideBars() {
    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
    bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    bars.hide(WindowInsetsCompat.Type.systemBars());
  }
}
`);
} else if (wanted === 'pc') {
  const dir = `${build}pc-app/`;
  fresh(dir);
  cpSync(`${root}dist`, `${dir}www`, { recursive: true });
  cpSync(`${root}app/pc.cjs`, `${dir}main.cjs`);
  cpSync(`${root}public/symbol-512.png`, `${dir}symbol.png`);
  json(`${dir}package.json`, { name: short, productName: GAME_NAME, version: version ?? '0.1.0', main: 'main.cjs', private: true });
} else throw new Error('Aufruf: node app/prepare.ts android|pc|symbole');
