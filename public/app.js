(function () {
  'use strict';

  const form        = document.getElementById('registration-form');
  const nameInput   = document.getElementById('name');
  const dobInput    = document.getElementById('dob');
  const emailInput  = document.getElementById('email');
  const submitBtn   = document.getElementById('submit-btn');
  const feedbackEl  = document.getElementById('email-feedback');
  const spinnerEl   = document.getElementById('email-spinner');
  const formCard    = document.getElementById('form-card');
  const successCard = document.getElementById('success-message');

  // ── State ──────────────────────────────────────────────────────────────────
  let debounceTimer    = null;
  let currentRequest   = null;   // AbortController for in-flight fetch
  let emailValidated   = false;  // true only after AI confirms valid
  let emailCurrentValue = '';    // stale response guard

  // ── Name & DOB: just update submit button on change ────────────────────────
  nameInput.addEventListener('input', updateSubmitButton);
  dobInput.addEventListener('change', updateSubmitButton);

  // ── Email: debounced AI validation ─────────────────────────────────────────
  emailInput.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    cancelCurrentRequest();

    const value = emailInput.value.trim();

    // Reset validated flag whenever the user changes the email
    emailValidated = false;
    updateSubmitButton();

    if (value.length < 5) {
      clearEmailFeedback();
      return;
    }

    showSpinner();
    debounceTimer = setTimeout(() => validateEmail(value), 600);
  });

  // Immediately validate on blur if not already done
  emailInput.addEventListener('blur', () => {
    clearTimeout(debounceTimer);
    const value = emailInput.value.trim();
    if (value.length >= 5 && !emailValidated) {
      validateEmail(value);
    }
  });

  // ── Form submit ────────────────────────────────────────────────────────────
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    formCard.style.display = 'none';
    successCard.style.display = 'block';
  });

  // ── Core validation function ───────────────────────────────────────────────
  async function validateEmail(email) {
    emailCurrentValue = email;

    const controller = new AbortController();
    currentRequest = controller;

    showSpinner();
    clearFeedbackText();

    try {
      const res = await fetch('/validate-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
        signal: controller.signal
      });

      // Stale guard: user may have typed more since this request was sent
      if (emailInput.value.trim() !== emailCurrentValue) return;

      hideSpinner();

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showFeedback('error', data.error || 'Validation service unavailable. Please try again.');
        emailValidated = false;
        updateSubmitButton();
        return;
      }

      const data = await res.json();

      if (data.error) {
        showFeedback('error', data.error);
        emailValidated = false;
      } else if (data.valid) {
        showFeedback('valid', data.reason);
        emailValidated = true;
      } else {
        showFeedback('invalid', data.reason);
        emailValidated = false;
      }

    } catch (err) {
      if (err.name === 'AbortError') return;  // cancelled — not an error
      hideSpinner();
      showFeedback('error', 'Network error. Please check your connection and try again.');
      emailValidated = false;
    }

    updateSubmitButton();
  }

  // ── Helpers ────────────────────────────────────────────────────────────────
  function cancelCurrentRequest() {
    if (currentRequest) {
      currentRequest.abort();
      currentRequest = null;
    }
  }

  function updateSubmitButton() {
    const nameOk  = nameInput.value.trim().length > 0;
    const dobOk   = dobInput.value !== '';
    submitBtn.disabled = !(nameOk && dobOk && emailValidated);
  }

  function showFeedback(state, message) {
    const prefix = state === 'valid' ? '✓ ' : '✗ ';
    feedbackEl.className = 'email-feedback ' + state;
    feedbackEl.textContent = prefix + message;
    feedbackEl.style.display = 'block';
  }

  function clearFeedbackText() {
    feedbackEl.style.display = 'none';
    feedbackEl.textContent = '';
    feedbackEl.className = 'email-feedback';
  }

  function clearEmailFeedback() {
    clearFeedbackText();
    hideSpinner();
  }

  function showSpinner() {
    spinnerEl.style.display = 'block';
    feedbackEl.style.display = 'none';
  }

  function hideSpinner() {
    spinnerEl.style.display = 'none';
  }
})();
