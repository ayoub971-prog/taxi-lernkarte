// Neuheiten: Einstieg in Ueben und Mehr, Trainingsseite als «Neuheiten» erkennbar, Zurueck zur App, offline im Service Worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('Neuheiten: grosser Einstieg in Üben und Mehr fuehrt zu training.html', () => {
  const html = read('index.html');
  for (const [panel, id] of [['panel-quiz', 'btn-neuheiten-quiz'], ['panel-mehr', 'btn-neuheiten-mehr']]) {
    const sec = html.split(`id="${panel}"`)[1].split('</section>')[0];
    assert.match(sec, new RegExp(`<a id="${id}" class="btn primary big neu-btn" href="training\\.html">🆕 Neuheiten</a>`));
    assert.match(sec, /neue Training/);
  }
  assert.equal((html.match(/class="nav-btn"/g) || []).length, 6, 'untere Leiste bleibt bei 6 Knoepfen');
});

test('Neuheiten: Knopf mindestens 48 px, Schreibweise mit ss', () => {
  const css = read('styles.css');
  assert.ok(Number(css.match(/\.btn\.neu-btn \{[^}]*min-height: (\d+)px/)[1]) >= 48);
  const html = read('index.html') + read('training.html');
  assert.ok(!html.includes('ß'));
});

test('Neuheiten: Trainingsseite traegt «Neuheiten», Zurueck fuehrt zur App, Dateien im Service Worker', () => {
  const t = read('training.html');
  assert.match(t, /<h1 id="tr-title">Neuheiten /);
  assert.match(t, /<a href="index\.html" class="btn" id="tr-back">← Zurück<\/a>/);
  assert.match(t, /Alle Ziele mit Namen|tr-start/);
  const sw = read('sw.js');
  for (const f of ['index.html', 'training.html', 'training.css', 'js/training.js', 'js/training-logic.js', 'styles.css']) assert.ok(sw.includes(`'${f}`), f + ' im Service Worker');
});
