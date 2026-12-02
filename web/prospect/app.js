import { initializeOffer } from './offer-ui.js';

document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('prospectForm');
    const successMessage = document.getElementById('successMessage');
    const submitButton = form.querySelector('button[type="submit"]');

    initializeOffer({
        elements: {
            title: document.getElementById('offerTitle'),
            description: document.getElementById('offerDescription'),
            price: document.getElementById('offerPrice'),
            selector: document.getElementById('offerSelector'),
            checkoutButton: document.getElementById('checkoutButton'),
            error: document.getElementById('offerError'),
            preselectedMessage: document.getElementById('offerPreselectedMessage'),
        },
        submitConversation: () => submitProspectForm(),
    });

    // Success toast notification
    function showSuccessToast(message) {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.innerHTML = `<span class="toast-content">${message}</span>`;
        toast.style.display = 'block';
        toast.style.animation = 'fadeInOut 4s forwards';
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.remove();
        }, 4000);
    }

    // Error toast notification (error variant)
    function showErrorToast(message) {
        const toast = document.createElement('div');
        toast.className = 'toast error';
        toast.innerHTML = `<span class="toast-content">${message}</span>`;
        toast.style.display = 'block';
        toast.style.animation = 'fadeInOut 4s forwards';
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.remove();
        }, 4000);
    }

    async function submitProspectForm() {
        if (!form.reportValidity()) return false;

        const data = Object.fromEntries(new FormData(form).entries());
        data.created_at = new Date().toISOString();
        submitButton.disabled = true;
        submitButton.textContent = 'Submitting...';

        try {
            const response = await fetch('/api/prospects', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.detail || 'Failed to submit form');
            }

            return true;
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = 'Submit Conversation';
        }
    }

    form.addEventListener('submit', async function(e) {
        e.preventDefault();

        try {
            if (await submitProspectForm()) {
                showSuccessToast('✅ Your submission was successful!');
                window.location.href = '/thank-you';
            }
        } catch (error) {
            console.error('Error:', error);
            showErrorToast('❌ Error submitting form. Please try again later.');
        }
    });

    // Add form validation visual feedback
    const inputs = form.querySelectorAll('input, textarea, select');

    inputs.forEach(input => {
        input.addEventListener('blur', function() {
            if (this.value.trim() !== '' && this.checkValidity()) {
                this.style.borderColor = 'var(--tertiary-container)';
            } else if (this.value.trim() !== '' && !this.checkValidity()) {
                this.style.borderColor = 'var(--error)';
            } else {
                this.style.borderColor = 'var(--outline-variant)';
            }
        });

        input.addEventListener('input', function() {
            if (this.style.borderColor === 'var(--error)' && this.checkValidity()) {
                this.style.borderColor = 'var(--tertiary-container)';
            }
        });
    });
});
