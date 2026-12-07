document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('adminLoginForm');
  const emailInput = document.getElementById('adminEmail');
  const passwordInput = document.getElementById('adminPassword');
  const toggleBtn = document.getElementById('toggleAdminPasswordBtn');
  const submitBtn = document.getElementById('adminLoginSubmitBtn');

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
    HospitalAPI.hideAlert('adminLoginAlert');

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      HospitalAPI.showAlert('adminLoginAlert', 'Please enter your administrator email and password.', 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing In...';

    try {
      const res = await HospitalAPI.apiRequest('/admin/login/', {
        method: 'POST',
        body: { email, password },
        redirectOn401: false
      });
      HospitalAPI.saveAuthToken('admin', res.token);
      window.location.href = '/admin-dashboard.html';
    } catch (err) {
      HospitalAPI.showAlert('adminLoginAlert', err.message || 'Invalid administrator credentials.', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In to Admin Panel';
    }
  });
});
