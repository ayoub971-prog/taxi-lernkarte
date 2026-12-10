// Neuheiten (Browser): Einstieg in Üben und Mehr, Tipp fuehrt zu training.html (Namen-Ansicht), «← Zurück» zur App,
// Training startet ohne Zielnamen. Start: node tests/browser-neuheiten.mjs (braucht Internet fuer Kacheln)
import assert from 'node:assert/strict';
import { launch, sleep } from './cdp.mjs';

const PORT = 18801, DBG = 19371;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/neuheiten';
const b = await launch({ port: PORT, dbg: DBG, shots: SHOTS, width: 412, height: 915 });
const { ev, waitFor, shot, click, viewport, step, send, errors } = b;
const go = async (url) => { await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${url}` }); };
const names = () => ev(`return document.querySelectorAll('.tr-nmi .nm').length`);
const box = (sel) => ev(`const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, vw: innerWidth }`);

await viewport(412, 915, 2);
await go('index.html');
await waitFor('document.querySelector("#nav")', 20000);
await waitFor('document.querySelector("#dlg-intro").open', 5000);
await click('#dlg-intro button'); await waitFor('!document.querySelector("#dlg-intro").open', 3000);
await sleep(800);
const mainBefore = await ev(`return localStorage.getItem('taxi-lernkarte-v1')`);

for (const [view, id, name] of [['quiz', '#btn-neuheiten-quiz', '01-ueben-einstieg'], ['mehr', '#btn-neuheiten-mehr', '02-mehr-einstieg']]) {
  await step(`Einstieg «Neuheiten» im Bereich ${view}: sichtbar ganz oben, gross, Satz dabei`, async () => {
    await click(`.nav-btn[data-view="${view}"]`);
    await waitFor(`document.querySelector('#panel-${view}') && !document.querySelector('#panel-${view}').hidden`);
    const r = await box(id);
    assert.ok(r.h >= 48 && r.h >= 60, 'Höhe ' + r.h); assert.ok(r.w > 300, 'Breite ' + r.w);
    assert.ok(r.top >= 0 && r.bottom <= r.vh, 'im ersten Bildschirm sichtbar');
    const t = await ev(`const a = document.querySelector(${JSON.stringify(id)}); return { txt: a.textContent, href: a.getAttribute('href'), fs: parseFloat(getComputedStyle(a).fontSize), hint: a.parentElement.querySelector('.hint').textContent }`);
    assert.equal(t.txt, '🆕 Neuheiten'); assert.equal(t.href, 'training.html'); assert.ok(t.fs >= 20);
    assert.match(t.hint, /neue Training/);
    assert.equal(await ev(`return document.querySelectorAll('#nav .nav-btn').length`), 6);
    await shot(name, 300);
  });
}

await step('Tipp auf «Neuheiten» (in Üben) öffnet die Trainingsseite mit Überschrift «Neuheiten» und Namen-Ansicht', async () => {
  await click('.nav-btn[data-view="quiz"]');
  await waitFor(`!document.querySelector('#panel-quiz').hidden`);
  await click('#btn-neuheiten-quiz');
  await waitFor('window.__training', 25000);
  const r = await ev(`return { path: location.pathname, h1: document.querySelector('#tr-title').textContent, title: document.title, text: document.body.innerText }`);
  assert.match(r.path, /training\.html$/); assert.match(r.h1, /^Neuheiten/); assert.match(r.title, /Neuheiten/);
  assert.match(r.text, /Alle Ziele mit Namen/); assert.match(r.text, /Heute üben/);
  await waitFor('document.querySelectorAll(".tr-nmi .nm").length >= 3', 20000);
  await waitFor('document.querySelectorAll(".leaflet-tile-loaded").length > 3', 20000).catch(() => {});
  await shot('03-neuheiten-start-mit-namen', 600);
});

await step('Training starten: Zielnamen weg; Lernstand der Haupt-App unberührt', async () => {
  await click('#tr-go');
  await waitFor('document.body.dataset.view === "play"');
  assert.equal(await ev(`return __training.labelCount()`), 0);
  assert.equal(await ev(`return localStorage.getItem('taxi-lernkarte-v1')`), mainBefore, 'Haupt-App-Lernstand unverändert');
  await shot('04-neuheiten-frage-ohne-namen', 300);
});

await step('«← Zurück» führt zur App; auch Einstieg aus «Mehr» öffnet training.html', async () => {
  await go('training.html'); await waitFor('window.__training', 25000);
  const href = await ev(`return document.querySelector('#tr-back').getAttribute('href')`);
  assert.equal(href, 'index.html');
  await click('#tr-back');
  await waitFor('document.querySelector("#nav")', 20000);
  assert.match(await ev(`return location.pathname`), /(index\.html|\/)$/);
  await click('.nav-btn[data-view="mehr"]');
  await waitFor(`!document.querySelector('#panel-mehr').hidden`);
  await click('#btn-neuheiten-mehr');
  await waitFor('window.__training', 25000);
  assert.match(await ev(`return location.pathname`), /training\.html$/);
});

await step('iPad-Breite (820×1180): Einstieg gross und sichtbar', async () => {
  await viewport(820, 1180, 2); await go('index.html'); await waitFor('document.querySelector("#nav")', 20000);
  await click('.nav-btn[data-view="quiz"]');
  await waitFor(`!document.querySelector('#panel-quiz').hidden`);
  const r = await box('#btn-neuheiten-quiz'); assert.ok(r.h >= 60 && r.bottom <= r.vh);
  await viewport(412, 915, 2);
});

await step('Keine Fehler in der Konsole', async () => {
  assert.deepEqual(errors.filter((e) => !/wmts\.geo\.admin|tile/.test(e)), []);
});

const failed = b.finish(SHOTS + '/ergebnis.txt');
process.exit(failed ? 1 : 0);
