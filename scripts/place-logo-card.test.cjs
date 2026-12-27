'use strict';

// Refonte: photos de présentation propres au commerce, sinon panneau logo sans image trompeuse.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');

test('PlaceLogo garde un composant de marque séparé et normalisé', () => {
  const src = read('components/PlaceCover.js');
  assert.match(src, /export function PlaceLogo/);
  const logo = src.slice(src.indexOf('export function PlaceLogo'), src.indexOf('export default function PlaceCover'));
  assert.doesNotMatch(logo, /circle|panel|backgroundColor: base/);
  assert.match(logo, /merchantLogoSource/);
});

test('Explorer, accueil mobile et accueil web utilisent une photo réelle ou panneau de marque', () => {
  for (const file of ['app/(tabs)/explore.js', 'app/(tabs)/index.js', 'app/index.web.js']) {
    const src = read(file);
    assert.match(src, /import PlaceCover from '.*components\/PlaceCover'/, file);
    assert.match(src, /<PlaceCover /, file);
    assert.match(src, /aspectRatio:\s*1\.6/, file);
  }
});

test('Explorer et accueil conservent des cartes homogènes et aucune commande publique déduite', () => {
  const home = read('app/(tabs)/index.js');
  const explore = read('app/(tabs)/explore.js');
  for (const file of [home, explore]) {
    assert.doesNotMatch(file, /const compactCard/);
    assert.match(file, /merchantCoverSource/);
    assert.match(file, /logoUrl: restaurantLogo\(item\)/);
    assert.match(file, /markSize=\{96\} badge/);
  }
  assert.match(home, /!isPublicListing && hasOpeningStatus/);
  assert.match(home, /const showDelivery = !isPublicListing && canOrderAtRestaurant/);
  assert.match(read('app/index.web.js'), /<PlaceCover place=\{place\} style=\{styles.placeCover\}/);
});
