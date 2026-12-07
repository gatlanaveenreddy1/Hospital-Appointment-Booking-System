document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('patientLoginForm');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const toggleBtn = document.getElementById('togglePasswordBtn');
  const submitBtn = document.getElementById('loginSubmitBtn');

  if (toggleBtn && passwordInput) {
    toggleBtn.addEventListener('click', () => {
      const isHidden = passwordInput.type === 'password';
      passwordInput.type = isHidden ? 'text' : 'password';
      toggleBtn.textContent = isHidden ? 'Hide' : 'Show';
    });
  }

  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    HospitalAPI.hideAlert('loginAlert');

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      HospitalAPI.showAlert('loginAlert', 'Please enter both your registered email and password.', 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing In...';

    try {
      const res = await HospitalAPI.apiRequest('/login/', {
        method: 'POST',
        body: { email, password },
        redirectOn401: false
      });
      HospitalAPI.saveAuthToken('patient', res.token);
      window.location.href = '/dashboard.html';
    } catch (err) {
      HospitalAPI.showAlert('loginAlert', err.message || 'Unable to sign in. Please check your credentials.', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In to Patient Portal';
    }
  });
});
