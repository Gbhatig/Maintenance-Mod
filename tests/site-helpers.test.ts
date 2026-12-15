import './helpers/alias';
import test from 'node:test';
import assert from 'node:assert/strict';
import { isOtherSiteContext, resolveSiteType } from '../src/lib/site-helpers';

test('resolveSiteType classifies HQ, CENTRAL, and SUB_SITE accurately', () => {
  assert.equal(resolveSiteType({ site_type: 'HQ', is_global: true }), 'HQ');
  assert.equal(resolveSiteType({ siteType: 'CENTRAL' }), 'CENTRAL');
  assert.equal(resolveSiteType({ site_type: 'SUB_SITE' }), 'SUB_SITE');
  assert.equal(resolveSiteType({ isGlobal: true }), 'HQ');
  assert.equal(resolveSiteType({}), 'SUB_SITE');
  assert.equal(resolveSiteType(null), 'HQ');
});

test('isOtherSiteContext returns true only for specific non-Central, non-HQ sites', () => {
  assert.equal(isOtherSiteContext('ALL', null), false);
  assert.equal(isOtherSiteContext(null, null), false);
  assert.equal(isOtherSiteContext('s-hq', { id: 's-hq', site_type: 'HQ', is_global: true }), false);
  assert.equal(isOtherSiteContext('s-cen', { id: 's-cen', site_type: 'CENTRAL' }), false);
  assert.equal(isOtherSiteContext('s-1', { id: 's-1', site_type: 'SUB_SITE' }), true);
  assert.equal(isOtherSiteContext('s-2', { id: 's-2' }), true);
});
