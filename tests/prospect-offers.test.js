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
        this.textContent = 'Your offer has been pre-selected from the link you followed. Please use the form below to tell us how we can help, then continue to secure payment.';
        this.listeners = new Map();
    }

    addEventListener(type, listener) {
        this.listeners.set(type, listener);
    }

    async dispatch(type) {
        await this.listeners.get(type)?.();
    }
}

function setup({
    search = '',
    offers = [configuredOffer],
    defaultCode = DEFAULT_OFFER_CODE,
    submitConversation = async () => true,
} = {}) {
    const elements = {
        title: new FakeElement(),
        description: new FakeElement(),
        price: new FakeElement(),
        selector: new FakeElement(),
        checkoutButton: new FakeElement(),
        error: new FakeElement(),
        preselectedMessage: new FakeElement(),
    };
    const navigations = [];

    initializeOffer({
        elements,
        search,
        offers,
        defaultCode,
        now: NOW,
        navigate: (url) => navigations.push(url),
        submitConversation,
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

test('a valid offer code displays preselection guidance without redirecting', async () => {
    let submissions = 0;
    const { elements, navigations } = setup({
        search: `?campaign=offer-page&offer=${DEFAULT_OFFER_CODE}`,
        submitConversation: async () => {
            submissions += 1;
            return true;
        },
    });

    assert.equal(elements.selector.checked, true);
    assert.equal(elements.preselectedMessage.hidden, false);
    assert.match(elements.preselectedMessage.textContent, /use the form below to tell us how we can help/);
    assert.deepEqual(navigations, []);
    assert.equal(submissions, 0);
});

test('an unknown offer code does not show preselection guidance', () => {
    const { elements } = setup({ search: '?offer=not-configured' });
    assert.equal(elements.preselectedMessage.hidden, true);
});

test('checkout submits the conversation before navigating and prevents duplicate actions', async () => {
    const actions = [];
    let releaseSubmission;
    const submission = new Promise((resolve) => {
        releaseSubmission = () => {
            actions.push('submitted');
            resolve(true);
        };
    });
    const { elements, navigations } = setup({
        search: `?offer=${DEFAULT_OFFER_CODE}`,
        submitConversation: () => {
            actions.push('submit');
            return submission;
        },
    });

    const firstClick = elements.checkoutButton.dispatch('click');
    const secondClick = elements.checkoutButton.dispatch('click');
    assert.deepEqual(actions, ['submit']);
    assert.deepEqual(navigations, []);
    assert.equal(elements.checkoutButton.disabled, true);

    releaseSubmission();
    await Promise.all([firstClick, secondClick]);
    assert.deepEqual(actions, ['submit', 'submitted']);
    assert.deepEqual(navigations, [CONFIGURED_PAYMENT_LINK]);
    assert.equal(elements.selector.disabled, true);
    assert.equal(elements.checkoutButton.textContent, 'Redirecting to Stripe…');
});

test('an incomplete conversation prevents checkout and restores the CTA', async () => {
    let submissions = 0;
    const { elements, navigations } = setup({
        search: `?offer=${DEFAULT_OFFER_CODE}`,
        submitConversation: async () => {
            submissions += 1;
            return false;
        },
    });

    await elements.checkoutButton.dispatch('click');
    assert.equal(submissions, 1);
    assert.deepEqual(navigations, []);
    assert.equal(elements.selector.disabled, false);
    assert.equal(elements.checkoutButton.disabled, false);
    assert.equal(elements.checkoutButton.textContent, 'Continue to secure payment');
});

test('a failed conversation submission prevents checkout and announces the error', async () => {
    const { elements, navigations } = setup({
        search: `?offer=${DEFAULT_OFFER_CODE}`,
        submitConversation: async () => {
            throw new Error('Submission failed');
        },
    });

    await elements.checkoutButton.dispatch('click');
    assert.deepEqual(navigations, []);
    assert.equal(elements.error.hidden, false);
    assert.equal(elements.error.textContent, 'Submission failed');
    assert.equal(elements.selector.disabled, false);
    assert.equal(elements.checkoutButton.disabled, false);
});

test('a visitor can explicitly select the default offer before checkout', async () => {
    let submissions = 0;
    const { elements, navigations } = setup({
        submitConversation: async () => {
            submissions += 1;
            return true;
        },
    });

    assert.equal(elements.preselectedMessage.hidden, true);
    elements.selector.checked = true;
    await elements.selector.dispatch('change');
    assert.equal(elements.checkoutButton.disabled, false);
    assert.deepEqual(navigations, []);

    await elements.checkoutButton.dispatch('click');
    assert.equal(submissions, 1);
    assert.deepEqual(navigations, [CONFIGURED_PAYMENT_LINK]);
});

test('a submitted conversation stays on the page when the Payment Link is invalid', async () => {
    let submissions = 0;
    const { elements, navigations } = setup({
        search: `?offer=${DEFAULT_OFFER_CODE}`,
        offers: [{ ...OFFERS[0], paymentLinkUrl: 'REPLACE_WITH_STRIPE_PAYMENT_LINK' }],
        submitConversation: async () => {
            submissions += 1;
            return true;
        },
    });

    await elements.checkoutButton.dispatch('click');

    assert.equal(submissions, 1);
    assert.deepEqual(navigations, []);
    assert.equal(elements.error.hidden, false);
    assert.match(elements.error.textContent, /conversation was submitted/);
    assert.equal(elements.checkoutButton.disabled, false);
});
