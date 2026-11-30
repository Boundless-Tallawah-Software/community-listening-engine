import { DEFAULT_OFFER_CODE, OFFERS } from './offers.js';

export function isOfferAvailable(offer, now = new Date()) {
    if (!offer?.active) return false;
    if (!offer.expiresAt) return true;

    const expirationTime = Date.parse(offer.expiresAt);
    return Number.isFinite(expirationTime) && expirationTime > now.getTime();
}

export function isValidStripePaymentLink(value) {
    try {
        const url = new URL(value);
        return url.origin === 'https://buy.stripe.com' && url.pathname.length > 1;
    } catch {
        return false;
    }
}

function formatPrice(offer) {
    if (offer.price == null || !offer.currency) return '';

    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: offer.currency,
        currencyDisplay: 'code',
        maximumFractionDigits: Number.isInteger(offer.price) ? 0 : 2,
    }).format(offer.price);
}

export function initializeOffer({
    elements,
    search = window.location.search,
    offers = OFFERS,
    defaultCode = DEFAULT_OFFER_CODE,
    now = new Date(),
    navigate = (url) => window.location.assign(url),
}) {
    const requestedCode = new URLSearchParams(search).get('offer');
    const requestedOffer = requestedCode
        ? offers.find((offer) => offer.code === requestedCode)
        : null;
    const urlOffer = isOfferAvailable(requestedOffer, now) ? requestedOffer : null;
    const defaultOffer = offers.find((offer) => offer.code === defaultCode);
    const displayedOffer = urlOffer || defaultOffer;

    if (!displayedOffer) {
        throw new Error('No default offer is configured.');
    }

    let selectedOffer = urlOffer;
    let redirecting = false;

    elements.title.textContent = displayedOffer.title;
    elements.description.textContent = displayedOffer.description;
    elements.price.textContent = formatPrice(displayedOffer);
    elements.price.hidden = !elements.price.textContent;
    elements.selector.checked = Boolean(selectedOffer);
    elements.checkoutButton.disabled = !selectedOffer;

    function showError(message) {
        elements.error.textContent = message;
        elements.error.hidden = !message;
    }

    if (requestedCode && !urlOffer) {
        showError('The requested offer is unavailable. Select the displayed offer if it is available, or continue with the contact form below.');
    } else {
        showError('');
    }

    elements.selector.addEventListener('change', () => {
        const wantsSelection = elements.selector.checked;
        redirecting = false;
        selectedOffer = wantsSelection && isOfferAvailable(displayedOffer, now)
            ? displayedOffer
            : null;
        elements.selector.checked = Boolean(selectedOffer);
        elements.checkoutButton.disabled = !selectedOffer;
        showError(wantsSelection && !selectedOffer ? 'This offer is unavailable.' : '');
    });

    elements.checkoutButton.addEventListener('click', () => {
        if (redirecting || !selectedOffer) return;
        if (!isValidStripePaymentLink(selectedOffer.paymentLinkUrl)) {
            showError('Secure payment is not configured for this offer yet. Please use the contact form below.');
            return;
        }

        redirecting = true;
        elements.selector.disabled = true;
        elements.checkoutButton.disabled = true;
        elements.checkoutButton.textContent = 'Redirecting to Stripe…';
        showError('');
        navigate(selectedOffer.paymentLinkUrl);
    });
}
