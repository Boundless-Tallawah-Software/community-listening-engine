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
        },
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

    form.addEventListener('submit', async function(e) {
        e.preventDefault();

        // Gather form data
        const formData = new FormData(form);
        const data = Object.fromEntries(formData.entries());

        // Add timestamp
        data.created_at = new Date().toISOString();

        // Show loading state
        submitButton.disabled = true;
        submitButton.textContent = 'Submitting...';

        try {
            // Send data to API
            const response = await fetch('/api/prospects', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });

            if (response.ok) {
                // Show toast notification and redirect to thank you page
                showSuccessToast('✅ Your submission was successful!');
                window.location.href = '/thank-you';
            } else {
                const errorData = await response.json();
                throw new Error(errorData.detail || 'Failed to submit form');
            }
        } catch (error) {
            console.error('Error:', error);
            showErrorToast('❌ Error submitting form. Please try again later.');
            submitButton.disabled = false;
            submitButton.textContent = 'Submit Conversation';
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
