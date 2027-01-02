/* ==========================================================================
   VINATECH POOL — Shared Landing Page Logic (Tabs, Lead Form, Data Helpers)
   ========================================================================== */
(function () {
  'use strict';

  window.VINATECH_LP = {
    QUOTE_API_URL: 'https://script.google.com/macros/s/AKfycbzNlFMvKjtZazSatsKQClhirgwSxzefkG6NjoiB9pvZ13r0iahbCEI7t6RSDO6erkzD/exec',
    ZALO_URL: 'https://zalo.me/0934238218',
    MESSENGER_URL: 'https://m.me/vinateco.vn',
    lastSummary: ''
  };

  function isValidVietnamPhone(phone) {
    const cleaned = String(phone || '').replace(/[\s.\-()]/g, '');
    return /^(0|\+84|84)(3|5|7|8|9)[0-9]{8}$/.test(cleaned);
  }

  window.formatVND = function (num) {
    const rounded = Math.round(num / 10000) * 10000;
    return new Intl.NumberFormat('vi-VN').format(rounded) + ' đ';
  };

  window.prefillLeadNote = function (subjectText, noteText) {
    const subjectEl = document.getElementById('leadSubject');
    const noteEl = document.getElementById('leadNote');
    const target = document.getElementById('dang-ky-tu-van');
    if (subjectEl && subjectText) subjectEl.value = subjectText;
    if (noteEl && noteText) noteEl.value = noteText;
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => document.getElementById('leadName')?.focus(), 350);
  };

  window.openLpChat = async function (channel) {
    if (window.VINATECH_LP.lastSummary && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(window.VINATECH_LP.lastSummary);
        document.getElementById('copyToast')?.classList.remove('hidden');
      } catch (_) {}
    }
    const url = channel === 'zalo' ? window.VINATECH_LP.ZALO_URL : window.VINATECH_LP.MESSENGER_URL;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Accessible Tabs
  document.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"][data-tab-target]');
    if (!tab) return;
    const group = tab.closest('[data-tabs-group]');
    if (!group) return;
    const targetId = tab.getAttribute('data-tab-target');

    group.querySelectorAll('[role="tab"]').forEach((t) => {
      const active = t === tab;
      t.setAttribute('aria-selected', String(active));
    });
    group.querySelectorAll('[role="tabpanel"]').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== targetId);
    });
  });

  // Lead Form Handling
  const form = document.getElementById('lpQuoteForm');
  if (form) {
    const errBox = document.getElementById('quoteErrorBox');
    const successBox = document.getElementById('quoteSuccessBox');
    const submitBtn = document.getElementById('quoteSubmitBtn');

    const showErr = (msg) => {
      if (!errBox) return;
      errBox.textContent = msg;
      errBox.classList.remove('hidden');
    };

    form.addEventListener('input', () => {
      errBox?.classList.add('hidden');
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox?.classList.add('hidden');

      const name = document.getElementById('leadName')?.value.trim() || '';
      const phone = document.getElementById('leadPhone')?.value.trim() || '';
      const subject = document.getElementById('leadSubject')?.value.trim() || '';
      const note = document.getElementById('leadNote')?.value.trim() || '';
      const websiteUrl = document.getElementById('leadWebsite')?.value.trim() || '';
      const consent = document.getElementById('leadConsent')?.checked;

      if (!name) {
        showErr('Vui lòng nhập họ và tên của quý khách.');
        document.getElementById('leadName')?.focus();
        return;
      }
      if (!isValidVietnamPhone(phone)) {
        showErr('Số điện thoại chưa đúng định dạng di động Việt Nam (VD: 0909 123 456).');
        document.getElementById('leadPhone')?.focus();
        return;
      }
      if (!consent) {
        showErr('Vui lòng tích ô đồng ý xử lý dữ liệu cá nhân để gửi yêu cầu.');
        document.getElementById('leadConsent')?.focus();
        return;
      }

      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang gửi thông tin...';

      const payload = {
        name,
        phone,
        subject,
        note,
        website_url: websiteUrl,
        pageUrl: window.location.href,
        consent: true,
        consentAt: new Date().toISOString(),
        consentVersion: '2026-12-20'
      };

      try {
        const res = await fetch(window.VINATECH_LP.QUOTE_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          const err = new Error(data.message || 'Không thể gửi yêu cầu lúc này.');
          err.isServer = true;
          throw err;
        }
        window.VINATECH_LP.lastSummary =
          `Chào VINATECH POOL, tôi cần tư vấn:\n- Khách hàng: ${name}\n- SĐT: ${phone}\n- Nhu cầu: ${subject}\n- Ghi chú: ${note || 'Không có'}`;
        form.reset();
        form.classList.add('hidden');
        successBox?.classList.remove('hidden');
      } catch (err) {
        const msg = err?.isServer ? err.message : 'Không thể gửi yêu cầu lúc này.';
        showErr(msg + ' Quý khách vui lòng thử lại hoặc gọi trực tiếp 0934.238.218 / 0983.065.874.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  }
})();
