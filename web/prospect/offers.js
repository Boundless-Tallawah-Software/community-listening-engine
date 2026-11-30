/**
 * @typedef {Readonly<{
 *   code: string,
 *   title: string,
 *   description: string,
 *   price?: number,
 *   currency?: string,
 *   active: boolean,
 *   expiresAt?: string,
 *   paymentLinkUrl: string
 * }>} Offer
 */

export const DEFAULT_OFFER_CODE = 'caribbean-2026Q4-2027Q1-US4000';

/** @type {ReadonlyArray<Offer>} */
export const OFFERS = Object.freeze([
    Object.freeze({
        code: DEFAULT_OFFER_CODE,
        title: '3-Month Department Workflow & Software Checkup',
        description: 'A remote review of one department’s existing software, spreadsheets, and processes, with a written audit report and suggested integration roadmap.',
        price: 4000,
        currency: 'USD',
        active: true,
        expiresAt: '2027-02-15T23:59:59-04:00',
        // Configuration placeholder: replace with this offer's real https://buy.stripe.com/ Payment Link.
        paymentLinkUrl: 'REPLACE_WITH_STRIPE_PAYMENT_LINK',
    }),
]);
