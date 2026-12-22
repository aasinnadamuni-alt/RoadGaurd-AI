// ============================================================
// RoadGuard AI - Authentication & Landing Page Controller
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  UI.renderModeBanner();

  const tabs = document.querySelectorAll('.auth-tab');
  const loginForm = document.getElementById('login-form');
  const signupForm = document.getElementById('signup-form');
  const alertBox = document.getElementById('auth-alert');

  function showAlert(msg, type = 'error') {
    alertBox.textContent = msg;
    alertBox.className = `alert alert-${type}`;
    alertBox.style.display = 'block';
  }

  function clearAlert() {
    alertBox.style.display = 'none';
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      clearAlert();
      const target = tab.dataset.tab;
      loginForm.style.display = target === 'login' ? 'block' : 'none';
      signupForm.style.display = target === 'signup' ? 'block' : 'none';
    });
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('login-btn');
    btn.disabled = true;
    btn.textContent = 'Signing in...';
    try {
      const user = await Backend.signIn(email, password);
      window.location.href = user.role === 'admin' ? 'admin.html' : 'citizen.html';
    } catch (err) {
      showAlert(err.message || 'Sign in failed. Check your credentials.', 'error');
      btn.disabled = false;
      btn.textContent = 'Sign In';
    }
  });

  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const name = document.getElementById('signup-name').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const password = document.getElementById('signup-password').value;
    const btn = document.getElementById('signup-btn');
    btn.disabled = true;
    btn.textContent = 'Creating account...';
    try {
      await Backend.signUp(name, email, password);
      if (Backend.isLive) {
        showAlert('Account created! Please check your email to verify (if confirmation is enabled), then sign in.', 'success');
        btn.disabled = false;
        btn.textContent = 'Create Citizen Account';
      } else {
        window.location.href = 'citizen.html';
      }
    } catch (err) {
      showAlert(err.message || 'Could not create account.', 'error');
      btn.disabled = false;
      btn.textContent = 'Create Citizen Account';
    }
  });

  document.getElementById('demo-citizen-btn').addEventListener('click', async () => {
    await Backend.demoLogin('citizen');
    window.location.href = 'citizen.html';
  });

  document.getElementById('demo-admin-btn').addEventListener('click', async () => {
    await Backend.demoLogin('admin');
    window.location.href = 'admin.html';
  });
});
