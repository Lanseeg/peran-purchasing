import { test } from "node:test";
import assert from "node:assert/strict";
import { change, fit, initialRect, supplierPair } from "./src/app/geometry.ts";
const area = { width: 900, height: 600 };
const rect = { left: 80, top: 50, width: 380, height: 270 };

test("Déplacement limité aux bords", () => {
  assert.deepEqual(change(rect, area, "move", -100, 900), {
    ...rect,
    left: 0,
    top: 330,
  });
});
test("Redimensionnement ancré et borné", () => {
  assert.deepEqual(change(rect, area, "resize", 900, 900), {
    ...rect,
    width: 820,
    height: 550,
  });
  assert.deepEqual(change(rect, area, "resize", -500, -500), {
    ...rect,
    width: 320,
    height: 220,
  });
});
test("Le changement de taille de l’écran garde la fenêtre accessible", () => {
  const small = { width: 280, height: 180 };
  assert.deepEqual(fit(rect, small), { ...small, left: 0, top: 0 });
  assert.equal(rect.width, 380);
});
test("Les deux fenêtres initiales sont côte à côte", () => {
  const first = initialRect(0, area);
  assert.ok(first.left + first.width < initialRect(1, area).left);
});

test("supplier windows share desktop space without overlap and preserve the source side",()=>{
  for(const width of [680,900,1440,1920]){
    const area={width,height:520};
    const [a,b]=supplierPair({...rect,left:0},area);
    assert.ok(a.width>=320 && a.left+a.width<b.left);
    assert.equal(a.width,b.width);
    assert.deepEqual(fit(a,area),a);
    assert.deepEqual(fit(b,area),b);
    assert.deepEqual(supplierPair(b,area),[b,a]);
  }
});
