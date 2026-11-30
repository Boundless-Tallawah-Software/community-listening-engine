import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_OFFER_CODE, OFFERS } from '../web/prospect/offers.js';
import { initializeOffer } from '../web/prospect/offer-ui.js';

const NOW = new Date('2026-12-01T12:00:00-04:00');
const CONFIGURED_PAYMENT_LINK = 'https://buy.stripe.com/test_configured_offer';
const configuredOffer = { ...OFFERS[0], paymentLinkUrl: CONFIGURED_PAYMENT_LINK };

class FakeElement {
    constructor() {
        this.checked = false;
        this.disabled = false;
        this.hidden = false;
        this.textContent = '';
        this.listeners = new Map();
    }

    addEventListener(type, listener) {
        this.listeners.set(type, listener);
    }

    dispatch(type) {
        this.listeners.get(type)?.();
    }
}

function setup({ search = '', offers = [configuredOffer], defaultCode = DEFAULT_OFFER_CODE } = {}) {
    const elements = {
        title: new FakeElement(),
        description: new FakeElement(),
        price: new FakeElement(),
        selector: new FakeElement(),
        checkoutButton: new FakeElement(),
        error: new FakeElement(),
    };
    const navigations = [];

    initializeOffer({
        elements,
        search,
        offers,
        defaultCode,
        now: NOW,
        navigate: (url) => navigations.push(url),
    });

    return { elements, navigations };
}

test('the default offer renders unselected and does not initiate checkout', () => {
    const { elements, navigations } = setup();

    assert.equal(elements.title.textContent, configuredOffer.title);
    assert.equal(elements.description.textContent, configuredOffer.description);
    assert.match(elements.price.textContent, /USD/);
    assert.match(elements.price.textContent, /4,000/);
    assert.equal(elements.selector.checked, false);
    assert.equal(elements.checkoutButton.disabled, true);
    assert.equal(elements.error.hidden, true);

    elements.checkoutButton.dispatch('click');
    assert.deepEqual(navigations, []);
});

test('a valid offer code displays and selects its offer without redirecting', () => {
    const { elements, navigations } = setup({
        search: `?campaign=offer-page&offer=${DEFAULT_OFFER_CODE}`,
    });

    assert.equal(elements.title.textContent, configuredOffer.title);
    assert.equal(elements.selector.checked, true);
    assert.equal(elements.checkoutButton.disabled, false);
    assert.equal(elements.error.hidden, true);
    assert.deepEqual(navigations, []);
});

test('an unknown offer code announces an error and leaves the offer unselected', () => {
    const { elements, navigations } = setup({ search: '?offer=not-configured' });

    assert.equal(elements.selector.checked, false);
    assert.equal(elements.checkoutButton.disabled, true);
    assert.equal(elements.error.hidden, false);
    assert.match(elements.error.textContent, /unavailable/);
    assert.deepEqual(navigations, []);
});

test('an inactive offer code announces an error and leaves the offer unselected', () => {
    const inactiveOffer = { ...configuredOffer, code: 'inactive-offer', active: false };
    const { elements } = setup({
        search: '?offer=inactive-offer',
        offers: [configuredOffer, inactiveOffer],
    });

    assert.equal(elements.selector.checked, false);
    assert.equal(elements.checkoutButton.disabled, true);
    assert.equal(elements.error.hidden, false);
    assert.match(elements.error.textContent, /unavailable/);
});

test('an expired offer code announces an error and cannot be selected', () => {
    const expiredOffer = { ...configuredOffer, expiresAt: '2026-11-30T23:59:59-04:00' };
    const { elements } = setup({
        search: `?offer=${DEFAULT_OFFER_CODE}`,
        offers: [expiredOffer],
    });

    assert.equal(elements.selector.checked, false);
    assert.equal(elements.error.hidden, false);

    elements.selector.checked = true;
    elements.selector.dispatch('change');
    assert.equal(elements.selector.checked, false);
    assert.equal(elements.checkoutButton.disabled, true);
});

test('the CTA uses only the configured Payment Link and prevents duplicate actions', () => {
    const { elements, navigations } = setup({ search: `?offer=${DEFAULT_OFFER_CODE}` });

    assert.deepEqual(navigations, []);
    elements.checkoutButton.dispatch('click');
    elements.checkoutButton.dispatch('click');

    assert.deepEqual(navigations, [CONFIGURED_PAYMENT_LINK]);
    assert.equal(elements.checkoutButton.disabled, true);
    assert.equal(elements.selector.disabled, true);
    assert.equal(elements.checkoutButton.textContent, 'Redirecting to Stripe…');
});

test('a visitor can explicitly select the default offer before checkout', () => {
    const { elements, navigations } = setup();

    elements.selector.checked = true;
    elements.selector.dispatch('change');
    assert.equal(elements.checkoutButton.disabled, false);
    assert.deepEqual(navigations, []);

    elements.checkoutButton.dispatch('click');
    assert.deepEqual(navigations, [CONFIGURED_PAYMENT_LINK]);
});

test('an invalid Payment Link shows an error instead of redirecting', () => {
    const { elements, navigations } = setup({
        search: `?offer=${DEFAULT_OFFER_CODE}`,
        offers: [OFFERS[0]],
    });

    elements.checkoutButton.dispatch('click');

    assert.deepEqual(navigations, []);
    assert.equal(elements.error.hidden, false);
    assert.match(elements.error.textContent, /not configured/);
    assert.equal(elements.checkoutButton.disabled, false);
});
