const test = require('node:test'), assert = require('node:assert/strict');
const M = require('../assets/js/matcher.js'), data = require('../data/products.json'), samples = require('../data/samples.json');
const top = (id) => M.matchRecipe(samples.find(s => s.id === id).text, data).top.map(r => r.jar.id);

test('product data is complete and has no prices or costs', () => {
  assert.equal(data.jars.length, 11);
  data.jars.forEach(j => {
    ['id', 'name', 'ingredients', 'tags', 'bestFor', 'usage', 'howToAdd', 'whenToAdd', 'labelDirections', 'sizes'].forEach(k => assert.ok(j[k], j.id + ' missing ' + k));
    assert.ok(['label', 'tip'].includes(j.usage.source));
  });
  assert.doesNotMatch(JSON.stringify(data), /\$\d|price|cost|margin|gluten[- ]free|plant[- ]based/i);
});
test('parser finds title, ingredients and quantities', () => {
  const p = M.parseRecipe('Pot Roast\n\nIngredients\n2 1/2 lb beef roast\n½ cup beef broth\n\nDirections\nCook it.');
  assert.equal(p.title, 'Pot Roast'); assert.equal(p.ingredients.length, 2);
  assert.equal(p.ingredients[0].qty, 2.5); assert.equal(p.ingredients[0].unit, 'lb');
  assert.equal(p.ingredients[1].qty, 0.5); assert.equal(p.ingredients[1].unit, 'cup');
});
test('parser works without headers', () => {
  const p = M.parseRecipe('Pancakes\n2 cups flour\n1 tsp salt\nMix and cook on a griddle.');
  assert.equal(p.ingredients.length, 2); assert.equal(p.steps.length, 1);
});
test('markdown bullets and headings parse', () => {
  const p = M.parseRecipe('# Soup\n\n## Ingredients\n- 6 cups chicken broth\n- 1 tsp salt\n\n## Directions\nSimmer.');
  assert.equal(p.title, 'Soup'); assert.equal(p.ingredients.length, 2);
});
test('sample recipes land on the expected top jar', () => {
  assert.equal(top('green-bean')[0], 'cream-of-everything');
  assert.equal(top('pot-roast')[0], 'beef-bouillon');
  assert.equal(top('sloppy')[0], 'sloppy-joe');
  assert.equal(top('chicken-noodle')[0], 'chicken-style-bouillon');
  assert.equal(top('pancakes')[0], 'buttermilk-pancake');
  assert.equal(top('garlic-pasta')[0], 'creamy-garlic-pasta');
  assert.equal(top('chili-cornbread')[0], 'cornbread');
  const bg = top('biscuits-gravy'); assert.ok(bg.includes('buttermilk-biscuits') && bg.includes('country-gravy'));
});
test('amounts follow the label ratios', () => {
  const r = M.matchRecipe(samples.find(s => s.id === 'sloppy').text, data).top[0];
  assert.match(r.amount.text, /8 Tbsp/);
  const c = M.matchRecipe(samples.find(s => s.id === 'chicken-noodle').text, data).top[0];
  assert.match(c.amount.text, /8 Tbsp of mix into 8 cups/);
  const g = M.matchRecipe('Casserole\n3 cans cream of chicken soup\n2 cups rice', data).top[0];
  assert.match(g.amount.text, /1 cup of mix into 3 cups cold water/);
});
test('plain broth does not pull in beef bouillon, beef broth does not favour chicken', () => {
  const a = M.matchRecipe('Soup\n6 cups chicken broth\n2 cups noodles', data).results;
  assert.ok(a.find(r => r.id === 'chicken-style-bouillon').score > a.find(r => r.id === 'beef-bouillon').score);
  const b = M.matchRecipe('Beef Stew\n2 lb beef\n4 cups beef broth', data).results;
  assert.ok(b.find(r => r.id === 'beef-bouillon').score > b.find(r => r.id === 'chicken-style-bouillon').score);
});
test('unrelated or empty text is handled', () => {
  assert.equal(M.matchRecipe('', data).empty, true);
  const r = M.matchRecipe('Fruit Salad\n2 apples\n1 cup grapes\nToss.', data);
  assert.equal(r.top.length, 0);
});
test('every breakdown line has points and scores stay in 0..100', () => {
  samples.forEach(s => M.matchRecipe(s.text, data).results.forEach(r => { assert.ok(r.score >= 0 && r.score <= 100); r.breakdown.forEach(b => assert.ok(b.pts > 0 && b.text)); }));
});
